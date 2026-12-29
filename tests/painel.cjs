const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {PGlite} = require('@electric-sql/pglite');
const {PGLiteSocketServer} = require('@electric-sql/pglite-socket');
const {PrismaPg} = require('@prisma/adapter-pg');
const {PrismaClient} = require('@prisma/client');
const {indicadores} = require('../indicadores.ts');

// Referência anterior para conferir os dez valores e medir as leituras.
async function anterior(prisma,where) {
    const [base,forms,riscos,comOficina,comDiagnostica] = await prisma.$transaction([
      prisma.estudante.aggregate({where,_count:true,_avg:{percentualFalta:true}}),
      prisma.estudante.groupBy({where,by:['veioPeloForms'],_count:true}),
      prisma.estudante.groupBy({where,by:['riscoFalta'],_count:true}),
      prisma.estudante.count({where:{...where,oficinas:{some:{}}}}),
      prisma.estudante.count({where:{...where,avaliacoes:{some:{tipo:'Diagnóstica'}}}}),
    ],{isolationLevel:'RepeatableRead'});
    const risco = valor => riscos.find(x=>x.riscoFalta===valor)?._count ?? 0;
    const origem = valor => forms.find(x=>x.veioPeloForms===valor)?._count ?? 0;
    return {
      total:base._count,formsSim:origem(true),formsNao:origem(false),formsSemRegistro:origem(null),
      comOficina,mediaFalta:Number((base._avg.percentualFalta ?? 0).toFixed(2)),
      altoRisco:risco('Alto Risco'),medioRisco:risco('Médio Risco'),baixoRisco:risco('Baixo Risco'),
      comDiagnostica,
    };
}

async function testar() {
  const db = await PGlite.create();
  const porta = 55439;
  const socket = new PGLiteSocketServer({db,host:'127.0.0.1',port:porta});
  const adapter = new PrismaPg({connectionString:'postgresql://postgres:postgres@127.0.0.1:'+porta+'/postgres'});
  const prisma = new PrismaClient({adapter,log:[{emit:'event',level:'query'}]});
  let leituras = 0;
  prisma.$on('query',e=>{if (/^\s*SELECT/i.test(e.query)) leituras++});
  try {
    const migracoes = ['20261225233926_init','20261228160000_forms_opcional']
      .map(m=>readFileSync('prisma/migrations/'+m+'/migration.sql','utf8')).join('\n');
    await db.exec(migracoes);
    await db.exec('CREATE SCHEMA pim_202612; SET search_path TO pim_202612;');
    await db.exec(migracoes);
    await db.exec(`
      INSERT INTO "Unidade"(nome) VALUES ('Restrita');
      INSERT INTO "Curso"(nome) VALUES ('Teste');
      INSERT INTO "Turma"(codigo,periodo,"cursoId","unidadeId") VALUES ('P','Noite',1,1);
      INSERT INTO "Estudante"(nome,"turmaId") VALUES ('Exemplo',1);
      INSERT INTO "Avaliacao"("estudanteId",tipo) VALUES (1,'Diagnóstica');
      SET search_path TO public;
      INSERT INTO "Unidade"(nome) VALUES ('A'),('B');
      INSERT INTO "Curso"(nome) VALUES ('Teste');
      INSERT INTO "Turma"(codigo,periodo,"cursoId","unidadeId") VALUES ('T1','Manha',1,1),('T2','Noite',1,2);
      INSERT INTO "Oficina"(nome) VALUES ('A'),('B');
    `);
    await socket.start();
    const atual = filtro=>indicadores(prisma,filtro,false);
    assert.deepEqual(await atual({}),await anterior(prisma,{}));
    const tamanho = process.argv.includes('--medir') ? 5000 : 375;
    await db.exec(`
      INSERT INTO "Estudante"(nome,"turmaId","veioPeloForms","riscoFalta","percentualFalta")
      SELECT 'Aluno '||i,1+i%2,(ARRAY[true,false,null])[1+i%3],
        (ARRAY['Alto Risco','Médio Risco','Baixo Risco',null])[1+i%4],
        CASE WHEN i%5<>0 THEN i%101 END FROM generate_series(1,${tamanho}) i;
      INSERT INTO "EstudanteOficina"("estudanteId","oficinaId")
        SELECT e.id,o.id FROM "Estudante" e CROSS JOIN "Oficina" o WHERE e.id%3=0;
      INSERT INTO "Avaliacao"("estudanteId",tipo)
        SELECT e.id,t FROM "Estudante" e CROSS JOIN (VALUES ('Final'),('Diagnóstica'),('Diagnóstica')) x(t)
        WHERE e.id%7=0 OR t='Final';
      ANALYZE;
    `);
    for (const filtro of [{},{turmaId:1},{turmaId:2,veioPeloForms:false},{riscoFalta:null},
      {riscoFalta:'Médio Risco'},{veioPeloForms:null},{veioPeloForms:true},
      {turma:{periodo:'Noite',unidade:{nome:'B'}}},{turmaId:1,turma:{unidade:{nome:'B'}}},
      {turma:{unidade:{nome:"D'água"}}}]) {
      leituras=0;
      const referencia = await anterior(prisma,filtro);
      assert.equal(leituras,5);
      leituras=0;
      assert.deepEqual(await atual(filtro),referencia);
      assert.equal(leituras,1);
    }
    const restrito = await indicadores(prisma,{turma:{unidade:{nome:'Restrita'},periodo:'Noite'}},true);
    assert.equal(restrito.total,1);
    assert.equal(restrito.comDiagnostica,1);
    assert.equal(restrito.comOficina,0);
    console.log('Painel: equivalência, filtros e esquemas confirmados. SELECTs por chamada: 5 → 1.');
    if (process.argv.includes('--medir')) {
      const tempos = [[],[]];
      const operacoes = [()=>anterior(prisma,{}),()=>atual({})];
      for (let i=0;i<20;i++) for (const j of i%2 ? [1,0] : [0,1]) {
        const inicio = performance.now();
        await operacoes[j]();
        tempos[j].push(performance.now()-inicio);
      }
      const [antes,depois] = tempos.map(t=>{
        t.sort((a,b)=>a-b);
        return ((t[9]+t[10])/2).toFixed(2);
      });
      console.log('PGlite local, 5000 estudantes, mediana de 20 chamadas (ms)',{antes,depois});
    }
  } finally {
    await prisma.$disconnect();
    await socket.stop();
    await db.close();
  }
}
testar().catch(erro=>{console.error(erro);process.exitCode=1});
