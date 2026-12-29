import { Express } from 'express';
import { Prisma, PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { escopo, permitir } from './acesso';
import { criarBuscaPim } from './busca-pim';
import { indicadores, Selecao } from './indicadores';
const { abrir } = require('./scripts/sigilo.cjs');

const inteiro = z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(z.int().max(2147483647));
const texto = z.string().trim().min(1).max(150).optional();
const filtros = z.strictObject({
  local:texto, periodo:texto, risco:texto,
  forms:z.enum(['ALL','SIM','NÃO','SEM_REGISTRO']).optional(),
});
const lista = filtros.extend({
  search:texto, page:inteiro.default(1), limit:inteiro.default(30),
});
const turma = {include:{curso:true,unidade:true}} as const;

function selecionar({local,periodo,risco,forms}: z.infer<typeof filtros>) {
  const where: Selecao = {};
  if (risco && risco !== 'ALL') where.riscoFalta = risco === 'SEM_REGISTRO' ? null : risco;
  if (forms && forms !== 'ALL') where.veioPeloForms = forms === 'SEM_REGISTRO' ? null : forms === 'SIM';
  const filtro: NonNullable<Selecao['turma']> = {};
  if (local && local !== 'ALL') filtro.unidade = {nome:local};
  if (periodo && periodo !== 'ALL') filtro.periodo = periodo;
  if (Object.keys(filtro).length) where.turma = filtro;
  return where;
}

export function registrarConsultas(app: Express, prisma: PrismaClient, chave?: Buffer) {
  const nome = (e:{nome:string,id:number}):string => chave ? abrir(chave,e.nome,e.id+':nome') : e.nome;
  const buscarIds = chave ? criarBuscaPim(prisma,nome) : undefined;
  app.get('/api/health',async (_req,res)=>{
    await prisma.$queryRaw`SELECT 1`;
    res.json({status:'ok',programa:'Programa Instrutor Monitor - Senac',database:'PostgreSQL conectado',timestamp:new Date().toISOString()});
  });

  app.get('/api/dashboard/kpis',async (req,res)=>{
    const input = filtros.safeParse(req.query);
    if (!input.success) return res.status(400).json({error:'Filtros inválidos.'});
    const where = {...selecionar(input.data),...escopo(res)};
    res.json(await indicadores(prisma,where,!!chave));
  });

  const prontuarios = permitir('ADMIN','COORDENADOR','INSTRUTOR');
  app.get('/api/estudantes',prontuarios,async (req,res)=>{
    const input = lista.safeParse(req.query);
    if (!input.success) return res.status(400).json({error:'Filtros ou paginação inválidos.'});
    const {page,limit,search} = input.data;
    const take = Math.min(200,limit);
    const skip = (page-1)*take;
    if (skip>2147483647) return res.status(400).json({error:'Página fora do limite.'});
    const where: Prisma.EstudanteWhereInput = {...selecionar(input.data),...escopo(res)};
    if (search) {
      const busca = {contains:search,mode:'insensitive'} as const;
      // Os nomes cifrados da fotografia de dezembro só podem ser pesquisados localmente.
      const porNome = buscarIds ? {id:{in:await buscarIds(where,search)}} : {nome:busca};
      where.OR = [porNome,{turma:{codigo:busca}},{turma:{sala:busca}}];
    }
    const [total,data] = await prisma.$transaction([
      prisma.estudante.count({where}),
      prisma.estudante.findMany({where,skip,take,orderBy:{id:'asc'},include:{
        turma,_count:{select:{competencias:true,barreiras:true,oficinas:true,avaliacoes:true}},
      }}),
    ],{isolationLevel:'RepeatableRead'});
    res.json({data:data.map(e=>({...e,nome:nome(e)})),pagination:{total,page,limit:take,totalPages:Math.ceil(total/take)}});
  });

  app.get('/api/estudantes/:id',prontuarios,async (req,res)=>{
    const input = inteiro.safeParse(req.params.id);
    if (!input.success) return res.status(400).json({error:'ID inválido.'});
    res.locals.alvo = input.data;
    const e = await prisma.estudante.findUnique({where:{id:input.data,...escopo(res)},include:{
      turma,competencias:{include:{competencia:true}},barreiras:{include:{barreira:true}},
      oficinas:{include:{oficina:true}},avaliacoes:{orderBy:{criadoEm:'desc'}},
    }});
    if (!e) return res.status(404).json({error:'Estudante não encontrado.'});
    if (chave) for (const a of e.avaliacoes) {
      if (a.observacao) a.observacao = abrir(chave,a.observacao,e.id+':relato');
    }
    res.json({...e,nome:nome(e)});
  });
}
