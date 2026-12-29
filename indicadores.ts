import { Prisma, PrismaClient } from '@prisma/client';

// Mesma seleção usada pelo Prisma na listagem, incluindo o escopo da sessão.
export type Selecao = {
  turmaId?: number;
  riscoFalta?: string|null;
  veioPeloForms?: boolean|null;
  turma?: {periodo?:string; unidade?:{nome:string}};
};

type Painel = {
  total:number; formsSim:number; formsNao:number; formsSemRegistro:number;
  comOficina:number; mediaFalta:number|null; altoRisco:number; medioRisco:number;
  baixoRisco:number; comDiagnostica:number;
};

export async function indicadores(prisma:PrismaClient, filtro:Selecao, pim:boolean) {
  // O schema do adapter não qualifica automaticamente tabelas em SQL bruto.
  const schema = pim ? Prisma.sql`"pim_202612"` : Prisma.sql`"public"`;
  const {turmaId,riscoFalta,veioPeloForms,turma} = filtro;
  const regras:Prisma.Sql[] = [];
  if (turmaId!==undefined) regras.push(Prisma.sql`e."turmaId" = ${turmaId}`);
  if (riscoFalta!==undefined) regras.push(riscoFalta===null
    ? Prisma.sql`e."riscoFalta" IS NULL` : Prisma.sql`e."riscoFalta" = ${riscoFalta}`);
  if (veioPeloForms!==undefined) regras.push(veioPeloForms===null
    ? Prisma.sql`e."veioPeloForms" IS NULL` : Prisma.sql`e."veioPeloForms" = ${veioPeloForms}`);
  if (turma?.periodo) regras.push(Prisma.sql`t.periodo = ${turma.periodo}`);
  if (turma?.unidade) regras.push(Prisma.sql`u.nome = ${turma.unidade.nome}`);

  const [painel] = await prisma.$queryRaw<Painel[]>`
    SELECT count(*)::int AS total,
      count(*) FILTER (WHERE e."veioPeloForms")::int AS "formsSim",
      count(*) FILTER (WHERE NOT e."veioPeloForms")::int AS "formsNao",
      count(*) FILTER (WHERE e."veioPeloForms" IS NULL)::int AS "formsSemRegistro",
      avg(e."percentualFalta") AS "mediaFalta",
      count(*) FILTER (WHERE e."riscoFalta"='Alto Risco')::int AS "altoRisco",
      count(*) FILTER (WHERE e."riscoFalta"='Médio Risco')::int AS "medioRisco",
      count(*) FILTER (WHERE e."riscoFalta"='Baixo Risco')::int AS "baixoRisco",
      count(*) FILTER (WHERE e.id IN (
        SELECT "estudanteId" FROM ${schema}."EstudanteOficina"
      ))::int AS "comOficina",
      count(*) FILTER (WHERE e.id IN (
        SELECT "estudanteId" FROM ${schema}."Avaliacao" WHERE tipo='Diagnóstica'
      ))::int AS "comDiagnostica"
    FROM ${schema}."Estudante" e
    ${turma ? Prisma.sql`JOIN ${schema}."Turma" t ON t.id=e."turmaId"` : Prisma.empty}
    ${turma?.unidade ? Prisma.sql`JOIN ${schema}."Unidade" u ON u.id=t."unidadeId"` : Prisma.empty}
    ${regras.length ? Prisma.sql`WHERE ${Prisma.join(regras,' AND ')}` : Prisma.empty}
  `;
  return {...painel,mediaFalta:Number((painel.mediaFalta ?? 0).toFixed(2))};
}
