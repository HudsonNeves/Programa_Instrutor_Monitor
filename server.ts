import express, { ErrorRequestHandler } from 'express';
import { readFileSync } from 'node:fs';
import { timingSafeEqual } from 'node:crypto';
import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { registrarCadastros } from './cadastros';
import { registrarConsultas } from './consultas';
import { verificarDesenvolvimento } from './prisma/development';

const pim = process.argv.includes('--pim');
const desenvolvimento = process.argv.includes('--development');
if (pim && desenvolvimento) throw Error('Modos incompatíveis');
const config = pim ? dotenv.parse(readFileSync('.env.development')) : process.env;
if (!pim) dotenv.config({ path: desenvolvimento ? '.env.development' : '.env', quiet: true });
const url = config.DATABASE_URL;
if (!url) throw Error('Configure DATABASE_URL');
const destino = new URL(url);
const app = express();
app.disable('x-powered-by');
let chave: Buffer | undefined;
if (pim) {
  if (!destino.hostname.endsWith('.neon.tech') || !config.NEON_DEV_BRANCH_ID) throw Error('Destino inválido');
  process.env.NEON_DEV_BRANCH_ID = config.NEON_DEV_BRANCH_ID;
  destino.searchParams.set('sslmode','verify-full');
  const {PIM_TOKEN} = dotenv.parse(readFileSync('.env.pim'));
  if (!/^[a-f0-9]{64}$/.test(PIM_TOKEN || '')) throw Error('Token inválido');
  chave = require('./scripts/sigilo.cjs').chave();
  const esperado = Buffer.from('Bearer ' + PIM_TOKEN);
  app.use((req,res,next) => {
    res.set('Cache-Control','no-store');
    const recebido = Buffer.from(req.headers.authorization || '');
    if (req.headers.origin || !['127.0.0.1','localhost'].includes(req.hostname)) return res.sendStatus(403);
    if (recebido.length !== esperado.length || !timingSafeEqual(recebido,esperado)) return res.sendStatus(401);
    next();
  });
}
const adapter = new PrismaPg({ connectionString: destino.href }, pim ? {schema:'pim_202612'} : {});
const prisma = new PrismaClient({adapter});
const port = Number(pim ? 3335 : config.PORT || (desenvolvimento ? 3334 : 3333));
app.use(express.json({limit:'64kb'}));
if (desenvolvimento) registrarCadastros(app,prisma,url);
registrarConsultas(app,prisma,chave);
const erros: ErrorRequestHandler = (err,_req,res,_next) => {
  const status = [400,413,415].includes(err.status) ? err.status : 500;
  res.status(status).json({error: status === 500 ? 'Falha interna na consulta.' : 'Corpo de requisição inválido.'});
};
app.use(erros);

async function iniciar() {
  if (pim || desenvolvimento) await prisma.$transaction(tx => verificarDesenvolvimento(tx,destino.href));
  app.listen(port,'127.0.0.1',()=>console.log(`API local em http://127.0.0.1:${port}`));
}
iniciar().catch(async ()=>{
  console.error('Não foi possível validar o destino do banco.');
  await prisma.$disconnect();
  process.exitCode=1;
});
