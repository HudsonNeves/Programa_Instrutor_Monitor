import express, { ErrorRequestHandler } from 'express';
import { readFileSync } from 'node:fs';
import { Acesso } from './acesso';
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
  chave = require('./scripts/sigilo.cjs').chave();
}
const adapter = new PrismaPg({ connectionString: destino.href }, pim ? {schema:'pim_202612'} : {});
const prisma = new PrismaClient({adapter});
const port = Number(pim ? 3335 : config.PORT || (desenvolvimento ? 3334 : 3333));
const acesso = new Acesso(destino, pim ? 'pim_202612' : desenvolvimento ? 'cadastros' : 'consulta');
app.use(express.static('frontend/dist',{index:'index.html',dotfiles:'deny'}));
acesso.registrar(app,prisma);
if (desenvolvimento) registrarCadastros(app,prisma,url);
registrarConsultas(app,prisma,chave);
const erros: ErrorRequestHandler = (err,_req,res,_next) => {
  const status = [400,413,415].includes(err.status) ? err.status : 500;
  res.status(status).json({error: status === 500 ? 'Falha interna na consulta.' : 'Corpo de requisição inválido.'});
};
app.use(erros);

async function iniciar() {
  if (pim || desenvolvimento) await prisma.$transaction(tx => verificarDesenvolvimento(tx,destino.href));
  if (process.argv.includes('--criar-admin')) {
    const email = process.argv.find(arg=>arg.startsWith('--email='))?.slice(8);
    await acesso.primeiroAdmin(email);
    await prisma.$disconnect();
    return;
  }
  app.listen(port,'127.0.0.1',()=>console.log(`API local em http://127.0.0.1:${port}`));
}
iniciar().catch(async ()=>{
  console.error('Confira o destino do banco e, ao criar o administrador, o e-mail e a existência de contas.');
  await prisma.$disconnect();
  process.exitCode=1;
});
