import { config } from 'dotenv';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

config({ path: '.env.development', quiet: true });
const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error('Configure DATABASE_URL em .env.development.');
const local = ['127.0.0.1', 'localhost', '[::1]'].includes(new URL(connectionString).hostname);

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

async function seed() {
  const ids = await prisma.$transaction(async (tx) => {
    const [destino] = await tx.$queryRaw<{ branch: string | null }[]>`
      SELECT current_setting('neon.branch_id', true) AS branch
    `;
    if (destino.branch || !local) {
      if (!destino.branch || destino.branch === 'br-fancy-tree-bngv25bu' ||
          destino.branch !== process.env.NEON_DEV_BRANCH_ID) {
        throw new Error('Seed bloqueado. Confira a branch de desenvolvimento do Neon.');
      }
    }
    // As demais tabelas dependem desses cadastros por chaves estrangeiras.
    const [estado] = await tx.$queryRaw<{ ocupado: boolean }[]>`
      SELECT EXISTS (SELECT FROM "Unidade") OR EXISTS (SELECT FROM "Curso")
          OR EXISTS (SELECT FROM "Competencia") OR EXISTS (SELECT FROM "Barreira")
          OR EXISTS (SELECT FROM "Oficina") AS ocupado
    `;
    if (estado.ocupado) {
      console.log('O banco já contém cadastros. Nenhuma alteração realizada.');
      return;
    }

    const turma = await tx.turma.create({
      data: {
        codigo: 'DEMO-01', periodo: 'Manha', sala: 'Sala 01',
        unidade: { create: { nome: 'Unidade Demo' } },
        curso: { create: { nome: 'Informática' } },
      },
    });

    const a = await tx.estudante.create({
      data: {
        nome: 'Estudante A', turmaId: turma.id, veioPeloForms: true,
        riscoFalta: 'Baixo Risco', percentualFalta: 10,
        competencias: { create: { competencia: { create: { nome: 'Organização de dados' } } } },
        avaliacoes: { create: { tipo: 'Diagnóstica', observacao: 'Organiza dados em tabelas.' } },
      },
    });
    const b = await tx.estudante.create({
      data: {
        nome: 'Estudante B', turmaId: turma.id, veioPeloForms: true,
        riscoFalta: 'Alto Risco', percentualFalta: 30,
        barreiras: { create: { barreira: { create: { nome: 'Acesso limitado a computador' } } } },
        oficinas: { create: { oficina: { create: { nome: 'Introdução a planilhas' } } } },
        avaliacoes: { create: { tipo: 'Diagnóstica', observacao: 'Recomendada prática de fórmulas básicas.' } },
      },
    });
    const c = await tx.estudante.create({
      data: { nome: 'Estudante C', turmaId: turma.id, veioPeloForms: false },
    });
    return [a.id, b.id, c.id];
  }, { timeout: 30000, isolationLevel: 'Serializable' });
  if (ids) console.log('Demonstração cadastrada. IDs dos estudantes A, B e C:', ids);
}

seed().catch((error) => {
  console.error('Falha ao executar o seed.', error.message?.startsWith('Seed bloqueado') ? error.message : error.code ?? error.name);
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
