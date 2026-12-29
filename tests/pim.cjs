// Verificação opcional, somente leitura, em uma instância iniciada pelo teste.
const {spawn} = require('node:child_process');
const {once} = require('node:events');
const assert = require('node:assert/strict');
const token = process.env.PIM_SESSAO;
if (!token) throw Error('Defina PIM_SESSAO com uma sessão de administrador ou coordenador.');

async function testar(){
  const args = process.argv.includes('--build') ? ['dist/server.js'] : ['--import','tsx','server.ts'];
  const api = spawn(process.execPath,[...args,'--pim'],{stdio:['ignore','pipe','inherit']});
  try {
    await Promise.race([once(api.stdout,'data'),once(api,'exit').then(()=>{throw Error('Falha ao iniciar')})]);
    const base = 'http://127.0.0.1:3335/api/';
    assert.equal((await fetch(base+'estudantes')).status,401);
    assert.equal((await fetch(base+'estudantes',{headers:{Authorization:'Bearer '+'X'.repeat(64)}})).status,401);
    async function get(path,status=200,method='GET'){
      const res = await fetch(base+path,{method,headers:{Authorization:'Bearer '+token}});
      assert.equal(res.status,status);
      assert.equal(res.headers.get('cache-control'),'no-store');
      if(status===200) return res.json();
    }
    await get('unidades',404,'POST');
    const painel = await get('dashboard/kpis');
    assert.deepEqual(painel,{total:375,formsSim:0,formsNao:0,formsSemRegistro:375,
      comOficina:207,mediaFalta:10.42,altoRisco:0,medioRisco:0,baixoRisco:0,comDiagnostica:25});
    const {data} = await get('estudantes?limit=200');
    const item = data.find(e=>e._count.avaliacoes);
    const ficha = await get('estudantes/'+item.id);
    assert(item.nome===ficha.nome && ficha.avaliacoes[0].observacao.length>0);
    const turma = await get('estudantes?search='+encodeURIComponent(item.turma.codigo));
    assert(turma.pagination.total>0);
    await get('estudantes/1.5',400);
    console.log('Acesso restrito, indicadores, listagem e prontuário verificados.');
  } finally {api.kill();}
}
testar().catch(e=>{console.error(e.code||e.name,e.stack?.split('\n').find(s=>s.includes('pim.cjs')));process.exitCode=1});
