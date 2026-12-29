const assert = require('node:assert/strict');
const {randomBytes} = require('node:crypto');
const {proteger,abrir} = require('../scripts/sigilo.cjs');
const {criarBuscaPim} = require('../busca-pim.ts');

const chave = randomBytes(32);
function amostra(total) {
  const dados = Array.from({length:total},(_,i)=>{
    const id = i*2+3;
    const nome = (i%5===0 ? 'Márcia' : 'João')+' Exemplo '+i;
    return {id,nome:proteger(chave,nome,id+':nome'),turmaId:i%2+1,veioPeloForms:i%3===0};
  });
  let leituras = 0;
  let aberturas = 0;
  const nome = e=>{
    aberturas++;
    return abrir(chave,e.nome,e.id+':nome');
  };
  const estudante = {
    async findMany({where,take,orderBy,select}) {
      leituras++;
      assert.deepEqual(orderBy,{id:'asc'});
      assert.deepEqual(select,{id:true,nome:true});
      assert(take<=500);
      const [filtro,cursor] = where.AND ?? [where];
      return dados.filter(e=>(!cursor || e.id>cursor.id.gt) &&
        Object.entries(filtro).every(([campo,v])=>e[campo]===v)).slice(0,take);
    }
  };
  return {dados,nome,estudante,buscar:criarBuscaPim({estudante},nome),
    contagem:()=>({leituras,aberturas})};
}

async function testar() {
  const {buscar,contagem,estudante,dados} = amostra(1201);
  const esperado = dados.filter((_,i)=>i%5===0);
  const [a,b] = await Promise.all([buscar({},'MÁR'),buscar({},'már')]);
  assert.deepEqual(a,esperado.map(e=>e.id));
  assert.deepEqual(a,b);
  await buscar({},'Már');
  assert.deepEqual(contagem(),{leituras:3,aberturas:1201});
  for (const turmaId of [1,2]) {
    const turma = esperado.filter(e=>e.turmaId===turmaId);
    assert.deepEqual(await buscar({turmaId},'már'),turma.map(e=>e.id));
    assert.deepEqual(await buscar({turmaId,veioPeloForms:false},'már'),
      turma.filter(e=>!e.veioPeloForms).map(e=>e.id));
  }
  assert.deepEqual(await buscar({},'inexistente'),[]);
  const findMany = estudante.findMany;
  estudante.findMany = async ()=>{throw Error('falha simulada')};
  await assert.rejects(buscar({},'joão'),/falha simulada/);
  estudante.findMany = findMany;
  assert.equal((await buscar({},'joão')).length,960);
  const agora = Date.now;
  try {
    Date.now = ()=>agora()+61000;
    const antes = contagem().aberturas;
    await buscar({},'már');
    assert.equal(contagem().aberturas-antes,1201);
  } finally {Date.now = agora}
  const pequeno = amostra(3);
  for (let i=0;i<65;i++) await pequeno.buscar({},String(i));
  await pequeno.buscar({},'64');
  assert.equal(pequeno.contagem().leituras,65);
  await pequeno.buscar({},'0');
  assert.equal(pequeno.contagem().leituras,66);
  const grande = amostra(5001);
  for (let i=0;i<2;i++) assert.equal((await grande.buscar({},'exemplo')).length,5001);
  assert.equal(grande.contagem().aberturas,10002);
  console.log('Busca cifrada: lotes, concorrência, filtros, turmas, falhas e expiração confirmados.');
}

async function medir(total) {
  const {dados,nome,buscar,contagem} = amostra(total);
  const inicio = performance.now();
  let referencia;
  for (let i=0;i<10;i++) {
    referencia = dados.filter(e=>nome(e).toLowerCase().includes('már')).map(e=>e.id);
  }
  const meio = performance.now();
  const antes = contagem().aberturas;
  for (let i=0;i<10;i++) assert.deepEqual(await buscar({},'már'),referencia);
  console.log({total,consultas:10,antesMs:Math.round(meio-inicio),
    depoisMs:Math.round(performance.now()-meio),antes,depois:contagem().aberturas-antes});
}

async function executar() {
  if (!process.argv.includes('--medir')) return testar();
  console.log('Filtro por nome em memória, com dados fictícios. Exclui rede, SQL e resposta HTTP.');
  for (const total of [375,5000]) await medir(total);
}
executar().catch(erro=>{console.error(erro);process.exitCode=1});
