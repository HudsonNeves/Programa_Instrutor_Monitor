const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { PGlite } = require('@electric-sql/pglite');
const { PGLiteSocketServer } = require('@electric-sql/pglite-socket');

async function testar() {
  const db = await PGlite.create();
  const socket = new PGLiteSocketServer({ db, host: '127.0.0.1', port: 55438 });
  let api;
  try {
    await db.exec(readFileSync('prisma/migrations/20261225233926_init/migration.sql', 'utf8'));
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
