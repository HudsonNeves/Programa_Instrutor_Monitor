const {readFileSync} = require('node:fs');
const {spawnSync} = require('node:child_process');
const assert = require('node:assert/strict');
const {Client} = require('pg');
const {PGlite} = require('@electric-sql/pglite');
const {chave,proteger,abrir} = require('./sigilo.cjs');

const resumo = `SELECT count(*)::int registros, count("percentualFalta")::int faltas,
  round(avg("percentualFalta")::numeric,2)::text media,
  count("veioPeloForms")::int forms, count("riscoFalta")::int riscos,
  (SELECT count(*)::int FROM "Unidade") unidades,
  (SELECT count(*)::int FROM "Curso") cursos,
  (SELECT count(*)::int FROM "Turma") turmas,
  (SELECT count(DISTINCT codigo)::int FROM "OrigemPim") codigos,
  (SELECT count(*)::int FROM "EstudanteCompetencia") competencias,
  (SELECT count(*)::int FROM "EstudanteBarreira") barreiras,
  (SELECT count(*)::int FROM "EstudanteOficina") oficinas,
  (SELECT count(DISTINCT "estudanteId")::int FROM "EstudanteOficina") participantes,
  (SELECT count(observacao)::int FROM "Avaliacao") relatos
  FROM "Estudante"`;

async function executar() {
  const [modo, arquivo] = process.argv.slice(2);
  assert(['simular','gravar','conferir'].includes(modo));
  const local = modo === 'simular';
  const key = local ? require('node:crypto').randomBytes(32) : chave(modo === 'gravar');
  let dados;
  if (modo !== 'conferir') {
    const leitura = spawnSync(process.env.PIM_PYTHON || 'python', ['scripts/extrair.py',arquivo], {encoding:'utf8'});
    assert.equal(leitura.status, 0, 'Leitura falhou');
    dados = JSON.parse(leitura.stdout);
    assert.equal(dados.length,375);
    for(const r of dados) for(const campo of ['nome','instrutor','relato']) {
      if(r[campo] == null) continue;
      const contexto = r.linha+':'+campo;
      const cifrado = proteger(key,r[campo],contexto);
      assert.equal(abrir(key,cifrado,contexto),r[campo]);
      r[campo] = cifrado;
    }
  }
  const env = local ? {} : require('dotenv').parse(readFileSync('.env.development'));
  if (!local) {
    const url = new URL(env.DATABASE_URL);
    assert(url.hostname.endsWith('.neon.tech') && env.NEON_DEV_BRANCH_ID);
    url.searchParams.set('sslmode','verify-full');
    env.DATABASE_URL = url.href;
  }
  const db = local ? await PGlite.create() : new Client({connectionString:env.DATABASE_URL});
  const sql = s => local ? db.exec(s) : db.query(s);
  try {
    if (!local) await db.connect();
    await sql(modo === 'conferir' ? 'BEGIN READ ONLY' : 'BEGIN');
    if (!local) {
      const {rows:[{branch}]} = await db.query("SELECT current_setting('neon.branch_id', true) branch");
      assert(branch && branch === env.NEON_DEV_BRANCH_ID && branch !== 'br-fancy-tree-bngv25bu');
    }
    if (dados) await sql('CREATE SCHEMA pim_202612; REVOKE ALL ON SCHEMA pim_202612 FROM PUBLIC');
    await sql('SET LOCAL search_path TO pim_202612');
    if (!local) {
      const {rows} = await db.query(`SELECT 1 FROM pg_roles WHERE rolcanlogin
        AND NOT (rolname='cloud_admin' AND rolsuper)
        AND NOT (rolname='neon_service' AND pg_has_role(oid,'pg_read_all_data','USAGE'))
        AND rolname <> current_user AND has_schema_privilege(oid,'pim_202612','USAGE')`);
      assert.equal(rows.length,0);
    }
    if (dados) {
      await sql(readFileSync('prisma/migrations/20261225233926_init/migration.sql','utf8'));
      await db.query(`CREATE TEMP TABLE entrada ON COMMIT DROP AS
        SELECT * FROM jsonb_to_recordset($1::jsonb) AS x(linha int,nome text,codigo text,
        turma text,unidade text,curso text,periodo text,falta float8,instrutor text,dias text,
        competencias text[],barreiras text[],oficinas text[],situacao text,evidencia text,
        questionario boolean,atividade text,data date,horario text,relato text)`,[JSON.stringify(dados)]);
      await sql(readFileSync('scripts/carga.sql','utf8'));
      const {rows} = await db.query(`SELECT count(*)::int n FROM entrada i
        JOIN "OrigemPim" o USING(linha) JOIN "Estudante" e ON e.id=o."estudanteId"
        JOIN "Turma" t ON t.id=e."turmaId" LEFT JOIN "Avaliacao" a ON a."estudanteId"=e.id
        WHERE e.nome=i.nome AND t.codigo=i.turma AND e."percentualFalta" IS NOT DISTINCT FROM i.falta
        AND a.observacao IS NOT DISTINCT FROM i.relato`);
      assert.equal(rows[0].n,375);
    }
    const leitura = await db.query(`SELECT o.linha,e.nome,o.instrutor,a.observacao relato
      FROM "OrigemPim" o JOIN "Estudante" e ON e.id=o."estudanteId"
      LEFT JOIN "Avaliacao" a ON a."estudanteId"=e.id`);
    assert.equal(leitura.rows.length,375);
    for(const r of leitura.rows) for(const campo of ['nome','instrutor','relato']) {
      if(r[campo]!=null) assert(abrir(key,r[campo],r.linha+':'+campo).length);
    }
    const {rows:[resultado]} = await db.query(resumo);
    console.log(resultado);
    const {media,...contagens} = resultado;
    assert.deepEqual(contagens,{registros:375,faltas:213,forms:0,riscos:0,unidades:3,cursos:20,
      turmas:61,codigos:47,competencias:312,barreiras:262,oficinas:364,participantes:207,relatos:25});
    await sql('COMMIT');
    console.log(modo, 'OK');
  } catch (e) {
    await sql('ROLLBACK').catch(()=>{});
    throw e;
  } finally {
    if (local) await db.close(); else await db.end();
  }
}
executar().catch(e=>{
  console.error('Carga não confirmada.',e.code || e.name, e.stack?.split('\n').find(s=>s.includes('importar.cjs')));
  process.exitCode=1;
});
