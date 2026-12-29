import { createHmac, randomBytes } from 'node:crypto';
import { setImmediate } from 'node:timers/promises';
import type { Prisma, PrismaClient } from '@prisma/client';

type Registro = {id:number; nome:string};
type Entrada = {validade:number; resultado:Promise<number[]>};
const lote = 500;
const limite = 64;

// Exclusivo da fotografia de dezembro, que não recebe edições pela API.
export function criarBuscaPim(prisma:PrismaClient, abrirNome:(e:Registro)=>string) {
  const cache = new Map<string,Entrada>();
  const segredo = randomBytes(32);

  async function buscar(where:Prisma.EstudanteWhereInput, termo:string) {
    const ids:number[] = [];
    let ultimo:number|undefined;
    for (;;) {
      const registros:Registro[] = await prisma.estudante.findMany({
        where:ultimo===undefined ? where : {AND:[where,{id:{gt:ultimo}}]},
        orderBy:{id:'asc'},take:lote,select:{id:true,nome:true},
      });
      for (const e of registros) {
        if (abrirNome(e).toLowerCase().includes(termo)) ids.push(e.id);
      }
      if (registros.length<lote) return ids;
      ultimo = registros[registros.length-1].id;
      await setImmediate();
    }
  }

  return async (where:Prisma.EstudanteWhereInput, pesquisa:string)=>{
    const termo = pesquisa.toLowerCase();
    const chave = createHmac('sha256',segredo).update(JSON.stringify([where,termo])).digest('hex');
    const agora = Date.now();
    for (const [id,item] of cache) if (item.validade<=agora) cache.delete(id);
    const existente = cache.get(chave);
    if (existente) return existente.resultado;

    // Compartilha a leitura entre requisições simultâneas, sem reter nomes em claro.
    if (cache.size>=limite) cache.delete(cache.keys().next().value!);
    const entrada = {validade:agora+60_000,resultado:buscar(where,termo)};
    cache.set(chave,entrada);
    try {
      const ids = await entrada.resultado;
      if (ids.length>5000 && cache.get(chave)===entrada) cache.delete(chave);
      return ids;
    } catch (erro) {
      if (cache.get(chave)===entrada) cache.delete(chave);
      throw erro;
    }
  };
}
