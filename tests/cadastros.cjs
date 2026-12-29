const assert = require('node:assert/strict');
const { readFileSync, mkdtempSync, rmSync } = require('node:fs');
const { join, resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { PGlite } = require('@electric-sql/pglite');
const { PGLiteSocketServer } = require('@electric-sql/pglite-socket');

async function testar() {
  const db = await PGlite.create();
  const socket = new PGLiteSocketServer({ db, host: '127.0.0.1', port: 55438, maxConnections:10 });
  let api;
  const cwd = mkdtempSync(join(require('node:os').tmpdir(),'pim-teste-'));
  try {
    await db.exec(readFileSync('prisma/migrations/20261225233926_init/migration.sql', 'utf8'));
    await db.exec(readFileSync('prisma/migrations/20261228160000_forms_opcional/migration.sql', 'utf8'));
    await socket.start();
    const args = ['--import',pathToFileURL(require.resolve('tsx')).href,resolve('server.ts'),'--development'];
    const opcoes = {
      cwd,
      env: { ...process.env, PORT: '13334', NEON_DEV_BRANCH_ID: '',
        DATABASE_URL: 'postgresql://postgres:postgres@127.0.0.1:55438/postgres' },
      stdio: ['ignore', 'pipe', 'inherit'],
    };
    const admin = spawn(process.execPath,[...args,'--criar-admin','--email=admin@example.org'],opcoes);
    let texto = '';
    admin.stdout.on('data',d=>texto+=d);
    assert.equal((await once(admin,'close'))[0],0);
    const senha = texto.trim().split(' ').pop();
    api = spawn(process.execPath,args,opcoes);
    const saida = once(api, 'exit');
    const inicio = await Promise.race([once(api.stdout, 'data'), saida]);
    assert.match(String(inicio[0]), /127\.0\.0\.1:13334/);
    const base = 'http://127.0.0.1:13334/api/';
    let headers = {Origin:'http://localhost:9999'};
    async function chamar(rota,status,body,method=body?'POST':'GET') {
      const r = await fetch(base+rota,{method,headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(body)});
      assert.equal(r.status,status,rota);
      assert.equal(r.headers.get('cache-control'),'no-store');
      if (r.headers.get('content-type')?.includes('application/json')) return r.json();
    }
    async function login(email) {
      const {token} = await chamar('auth/login',200,{email,senha});
      return {Authorization:'Bearer '+token};
    }
    await chamar('auth/login',403,{email:'admin@example.org',senha});
    headers = {Origin:new URL(base).origin};
    await chamar('health',401);
    await chamar('dashboard/base',401);
    await chamar('estudantes',401);
    await chamar('unidades',401,{nome:'X'});
    await chamar('auth/login',401,{email:'admin@example.org',senha:senha+'x'});
    const administrador = headers = await login('admin@example.org');
    await chamar('health',200);
    async function post(rota, dados, esperado) {
      const res = await fetch('http://127.0.0.1:13334/api/' + rota, {
        method: 'POST', headers: { ...headers,'Content-Type': 'application/json' }, body: JSON.stringify(dados),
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
      const res = await fetch('http://127.0.0.1:13334/api/'+path,{headers});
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
        method,headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(body),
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
    const outra = await post('turmas',{...dados,codigo:'T-02'},201);
    const fora = await post('estudantes',{nome:'Outro grupo',turmaId:outra.id},201);
    const monitor = {email:'monitor@example.org',senha,perfil:'MONITOR'};
    await chamar('usuarios',400,monitor);
    await chamar('usuarios',422,{...monitor,turmaId:999});
    const conta = await chamar('usuarios',201,{...monitor,turmaId:1});
    await chamar('usuarios',201,{email:'instrutor@example.org',senha,perfil:'INSTRUTOR',turmaId:1});
    await chamar('usuarios',201,{email:'coord@example.org',senha,perfil:'COORDENADOR'});
    const sessao = headers = await login(monitor.email);
    await chamar('dashboard/base',403);
    assert.equal((await chamar('dashboard/kpis',200)).total,4);
    await chamar('estudantes',403);
    await chamar('estudantes/1',403);
    await chamar('avaliacoes',403,{estudanteId:1,tipo:'Final'});
    await chamar('usuarios',403);
    headers = await login('instrutor@example.org');
    const painel = await chamar('dashboard/base',200);
    assert.equal(painel.dados.length,4);
    assert(painel.dados.every(a=>a.turma==='T-01' && !('observacao' in a)));
    assert.equal(painel.dados.find(a=>a.id===novo.id).oficinas[0],'Oficina A');
    assert.equal((await chamar('dashboard/base?apos=1',200)).dados.length,3);
    await chamar('dashboard/base?turmaId=2',400);
    assert.equal((await chamar('estudantes',200)).pagination.total,4);
    assert.equal((await chamar('estudantes?search=Outro',200)).pagination.total,0);
    await chamar('estudantes/1',200);
    await chamar('estudantes/'+fora.id,404);
    await chamar('avaliacoes',404,{estudanteId:fora.id,tipo:'Final'});
    await chamar('avaliacoes',201,{estudanteId:1,tipo:'Final'});
    await chamar('estudantes/1',403,{nome:'X'},'PATCH');
    await chamar('auth/logout',204,{},'POST');
    await chamar('auth/me',401);
    headers = await login('coord@example.org');
    assert.equal((await chamar('dashboard/kpis',200)).total,5);
    await chamar('estudantes/'+fora.id,200);
    await chamar('usuarios',403);
    await chamar('auditoria',403);
    await chamar('auth/senha',204,{atual:senha,nova:senha+'nova'},'PATCH');
    await chamar('auth/me',401);
    await chamar('auth/login',401,{email:'coord@example.org',senha});
    await chamar('auth/login',200,{email:'coord@example.org',senha:senha+'nova'});
    headers = administrador;
    await chamar('usuarios/'+conta.id,400,{perfil:'INSTRUTOR'},'PATCH');
    await chamar('usuarios/'+conta.id,204,{perfil:'INSTRUTOR',turmaId:outra.id},'PATCH');
    headers = sessao;
    await chamar('dashboard/kpis',401);
    const transferida = headers = await login(monitor.email);
    assert.equal((await chamar('estudantes',200)).pagination.total,1);
    await chamar('estudantes/1',404);
    headers = administrador;
    await chamar('usuarios/'+conta.id,204,{ativo:false},'PATCH');
    headers = transferida;
    await chamar('dashboard/kpis',401);
    headers = administrador;
    const log = await chamar('auditoria',200);
    assert(log.some(l=>l.rota==='/api/estudantes/:id' && l.alvo===fora.id && l.status===404));
    assert(!JSON.stringify(log).includes(senha));
    assert(!(await chamar('usuarios',200)).some(u=>'senha' in u));
    await alterar('estudantes/'+fora.id,'PATCH',200,{turmaId:1});
    await alterar('turmas/'+outra.id,'DELETE',204);
    console.log('Perfis, escopo por turma, auditoria e revogação confirmados.');
    await db.exec("SET neon.branch_id = 'br-fancy-tree-bngv25bu'");
    await post('unidades', { nome: 'Bloqueada' }, 403);
    api.kill();
    await saida;
    const consulta = spawn(process.execPath,args.slice(0,-1),opcoes);
    api = consulta;
    const encerrou = once(consulta,'exit');
    const pronto = await Promise.race([once(consulta.stdout,'data'),encerrou]);
    assert.match(String(pronto[0]), /127\.0\.0\.1:13334/);
    await chamar('health',401);
    await chamar('auth/login',401,{email:'admin@example.org',senha});
    consulta.kill();
    await encerrou;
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
    rmSync(cwd,{recursive:true,force:true,maxRetries:3});
  }
}

testar().catch(error => { console.error(error); process.exitCode = 1; });
