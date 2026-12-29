import type { Express, RequestHandler } from 'express';
import type { Prisma, PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { escopo } from './acesso';
import { DestinoBloqueado, verificarDesenvolvimento } from './prisma/development';

const texto = z.string().trim().min(1).max(150);
const id = z.number().int().positive().max(2147483647);
const caminho = z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(id);
const cadastro = z.strictObject({ nome: texto });
const turma = z.strictObject({
  codigo: texto, unidadeId: id, cursoId: id,
  periodo: texto.nullish(), sala: texto.nullish(),
});
const ids = z.array(id).max(100).refine(v=>new Set(v).size===v.length);
const estudante = z.strictObject({
  nome:texto, turmaId:id, percentualFalta:z.number().min(0).max(100).nullish(),
  veioPeloForms:z.boolean().nullish(),
  riscoFalta:z.enum(['Alto Risco','Médio Risco','Baixo Risco']).nullish(),
  competencias:ids.optional(), barreiras:ids.optional(), oficinas:ids.optional(),
});
const avaliacao = z.strictObject({
  estudanteId:id, tipo:texto, observacao:z.string().trim().min(1).max(12000).optional(),
});

type Tx = Prisma.TransactionClient;
export function registrarCadastros(app: Express, prisma: PrismaClient, url: string) {
  function executar<T>(schema:z.ZodType<T>, operacao:(tx:Tx,dados:T,id:number,turmaId?:number)=>Promise<unknown>, aceitaInstrutor=false):RequestHandler {
    return async (req,res)=>{
      const perfil = res.locals.usuario.perfil;
      if (!['ADMIN','COORDENADOR'].includes(perfil) &&
          !(perfil==='INSTRUTOR' && aceitaInstrutor)) return res.sendStatus(403);
      const numero = caminho.safeParse(req.params.id);
      if (req.params.id !== undefined && !numero.success) return res.status(400).json({error:'ID inválido.'});
      const dados = schema.safeParse(['GET','HEAD','DELETE'].includes(req.method) ? {} : req.body);
      if (!dados.success) return res.status(400).json({error:'Dados inválidos.',campos:dados.error.issues.map(i=>i.path)});
      try {
        const registro = await prisma.$transaction(async tx=>{
          await verificarDesenvolvimento(tx,url);
          return operacao(tx,dados.data,numero.data ?? 0,escopo(res).turmaId);
        });
        if (registro===null) return res.sendStatus(404);
        if (registro && typeof registro==='object' && 'id' in registro)
          res.locals.alvo = 'estudanteId' in registro ? registro.estudanteId : registro.id;
        if (req.method==='DELETE') return res.status(204).end();
        return res.status(req.method==='POST'?201:200).json(registro);
      } catch (error) {
        if (error instanceof DestinoBloqueado) return res.status(403).json({error:error.message});
        if (error instanceof Error && 'code' in error) {
          if (error.code==='P2025') return res.status(404).json({error:'Registro inexistente.'});
          if (error.code==='P2002') return res.status(409).json({error:'Cadastro já existente.'});
          if (error.code==='P2003') return res.status(req.method==='DELETE'?409:422).json({error:'Verifique os vínculos do cadastro.'});
        }
        return res.status(500).json({error:'Falha ao processar o cadastro.'});
      }
    };
  }
  const vazio = z.strictObject({});
  const preenchido = (v:object)=>Object.keys(v).length>0;
  for (const [rota,modelo] of [
    ['unidades','unidade'],['cursos','curso'],['competencias','competencia'],
    ['barreiras','barreira'],['oficinas','oficina'],
  ] as const) {
    const base = '/api/'+rota;
    // Os cinco catálogos têm o mesmo contrato de id e nome.
    const repo = (tx:Tx)=>tx[modelo] as Tx['unidade'];
    app.get(base,executar(vazio,tx=>repo(tx).findMany({orderBy:{nome:'asc'}})));
    app.post(base,executar(cadastro,(tx,data)=>repo(tx).create({data})));
    app.patch(base+'/:id',executar(cadastro,(tx,data,id)=>repo(tx).update({where:{id},data})));
    if (modelo==='unidade' || modelo==='curso') {
      app.delete(base+'/:id',executar(vazio,(tx,_,id)=>repo(tx).delete({where:{id}})));
    }
  }
  app.get('/api/turmas',executar(vazio,tx=>tx.turma.findMany({orderBy:{codigo:'asc'}})));
  app.post('/api/turmas',executar(turma,(tx,data)=>tx.turma.create({data})));
  app.patch('/api/turmas/:id',executar(turma.partial().refine(preenchido),
    (tx,data,id)=>tx.turma.update({where:{id},data})));
  app.delete('/api/turmas/:id',executar(vazio,(tx,_,id)=>tx.turma.delete({where:{id}})));
  app.post('/api/estudantes',executar(estudante,(tx,{competencias,barreiras,oficinas,...data})=>
    tx.estudante.create({data:{...data,veioPeloForms:data.veioPeloForms ?? null,
      competencias:{create:competencias?.map(competenciaId=>({competenciaId}))},
      barreiras:{create:barreiras?.map(barreiraId=>({barreiraId}))},
      oficinas:{create:oficinas?.map(oficinaId=>({oficinaId}))},
    }})));
  const edicao = estudante.omit({competencias:true,barreiras:true,oficinas:true}).partial().refine(preenchido);
  app.patch('/api/estudantes/:id',executar(edicao,(tx,data,id)=>tx.estudante.update({where:{id},data})));
  app.post('/api/avaliacoes',executar(avaliacao,async (tx,data,_,turmaId)=>{
    if (turmaId!==undefined) {
      const linhas = await tx.$queryRaw<{id:number}[]>`
        SELECT id FROM "Estudante" WHERE id=${data.estudanteId} AND "turmaId"=${turmaId} FOR UPDATE`;
      if (!linhas.length) return null;
    }
    return tx.avaliacao.create({data});
  },true));
}
