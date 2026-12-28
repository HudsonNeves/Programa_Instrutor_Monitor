const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { PGlite } = require('@electric-sql/pglite');
const { PGLiteSocketServer } = require('@electric-sql/pglite-socket');

async function testar() {
  const db = await PGlite.create();
  const socket = new PGLiteSocketServer({ db, host: '127.0.0.1', port: 55438, maxConnections:10 });
  let api;
  try {
    await db.exec(readFileSync('prisma/migrations/20261225233926_init/migration.sql', 'utf8'));
    await db.exec(readFileSync('prisma/migrations/20261228160000_forms_opcional/migration.sql', 'utf8'));
    await socket.start();
    api = spawn(process.execPath, ['--import', 'tsx', 'server.ts', '--development'], {
      env: { ...process.env, PORT: '13334', NEON_DEV_BRANCH_ID: '',
        DATABASE_URL: 'postgresql://postgres:postgres@127.0.0.1:55438/postgres' },
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    const saida = once(api, 'exit');
    const inicio = await Promise.race([once(api.stdout, 'data'), saida]);
    assert.match(String(inicio[0]), /127\.0\.0\.1:13334/);
    async function post(rota, dados, esperado) {
      const res = await fetch('http://127.0.0.1:13334/api/' + rota, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dados),
      });
      const json = await res.json();
      assert.equal(res.status, esperado, JSON.stringify(json));
      console.log(rota, res.status);
      return json;
    }
    const unidade = await post('unidades', { nome: 'Unidade Teste' }, 201);
    const curso = await post('cursos', { nome: 'Curso Teste' }, 201);
    const dados = { codigo: 'T-01', unidadeId: unidade.id, cursoId: curso.id };
    const turma = await post('turmas', dados, 201);
    await post('unidades', { nome: '  ' }, 400);
    await post('cursos', { nome: curso.nome }, 409);
    await post('turmas', { ...dados, codigo: 'T-02', cursoId: 999 }, 422);
    await db.exec(`
      INSERT INTO "Estudante"(nome,"turmaId","percentualFalta","veioPeloForms")
        VALUES ('Aluno A',1,0,true),('Aluno B',1,30,false),('Aluno C',1,null,null);
      INSERT INTO "Avaliacao"("estudanteId",tipo) VALUES (1,'Final'),(2,'Diagnóstica'),(2,'Diagnóstica');
    `);
    async function get(path, status=200) {
      const res = await fetch('http://127.0.0.1:13334/api/'+path);
      assert.equal(res.status,status,path);
      return res.json();
    }
    for (const path of ['estudantes/1.5','estudantes/0','estudantes?page=abc','estudantes?limit=1.5',
      'estudantes?limit=0','dashboard/kpis?forms=X']) await get(path,400);
    await get('estudantes/99',404);
    assert.equal((await get('estudantes/1')).nome,'Aluno A');
    assert.equal((await get('estudantes?page=2&limit=1')).data[0].nome,'Aluno B');
    assert.equal((await get('estudantes?search=t-01&limit=201')).pagination.limit,200);
    assert.equal((await get('estudantes?forms=SEM_REGISTRO')).pagination.total,1);
    assert.deepEqual(await get('dashboard/kpis'),{total:3,formsSim:1,formsNao:1,formsSemRegistro:1,
      comOficina:0,mediaFalta:15,altoRisco:0,medioRisco:0,baixoRisco:0,comDiagnostica:1});
    assert.equal((await get('dashboard/kpis?forms=SIM')).comDiagnostica,0);
    console.log('Consultas, filtros, validações e indicadores confirmados.');
    async function alterar(rota,method,status,body) {
      const res = await fetch('http://127.0.0.1:13334/api/'+rota,{
        method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body),
      });
      assert.equal(res.status,status,rota);
    }
    assert.equal((await get('unidades')).length,1);
    await alterar('turmas/1','PATCH',200,{sala:'Sala 2'});
    await alterar('turmas/1','DELETE',409);
    const extra = await post('cursos',{nome:'Temporário'},201);
    await alterar('cursos/'+extra.id,'PATCH',200,{nome:'Atualizado'});
    await alterar('cursos/'+extra.id,'DELETE',204);
    const oficina = await post('oficinas',{nome:'Oficina A'},201);
    const aluno = {nome:'Aluno D',turmaId:1};
    await post('estudantes',{...aluno,percentualFalta:101},400);
    await post('estudantes',{...aluno,oficinas:[999]},422);
    assert.equal((await get('dashboard/kpis')).total,3);
    const novo = await post('estudantes',{...aluno,oficinas:[oficina.id]},201);
    await alterar('estudantes/'+novo.id,'PATCH',200,{percentualFalta:0});
    await post('avaliacoes',{estudanteId:novo.id,tipo:'Diagnóstica'},201);
    const ficha = await get('estudantes/'+novo.id);
    assert.equal(ficha.oficinas.length,1);
    assert.equal(ficha.avaliacoes.length,1);
    assert.equal(ficha.percentualFalta,0);
    assert.equal(ficha.veioPeloForms,null);
    await db.exec("SET neon.branch_id = 'br-fancy-tree-bngv25bu'");
    await post('unidades', { nome: 'Bloqueada' }, 403);
    api.kill();
    await saida;
    const { rows } = await db.query(`
      SELECT t.id, t.codigo, u.nome AS unidade, c.nome AS curso
      FROM "Turma" t JOIN "Unidade" u ON u.id=t."unidadeId"
      JOIN "Curso" c ON c.id=t."cursoId"`);
    assert.deepEqual(rows, [{ id: turma.id, codigo: dados.codigo, unidade: unidade.nome, curso: curso.nome }]);
    assert.equal((await db.query('SELECT count(*)::int n FROM "Unidade"')).rows[0].n, 1);
    console.log('Registros e vínculos confirmados por SQL após encerrar a API.');
  } finally {
    if (api && api.exitCode === null && !api.killed) api.kill();
    await socket.stop();
    await db.close();
  }
}

testar().catch(error => { console.error(error); process.exitCode = 1; });
