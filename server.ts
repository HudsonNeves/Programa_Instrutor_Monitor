import express, { Request, Response } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { PrismaClient, Prisma } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { registrarCadastros } from './cadastros';
import { verificarDesenvolvimento } from './prisma/development';

const desenvolvimento = process.argv.includes('--development');
dotenv.config({ path: desenvolvimento ? '.env.development' : '.env', quiet: true });

const app = express();
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error('DATABASE_URL nao configurada.');
}
const adapter = new PrismaPg({ connectionString: databaseUrl });
const prisma = new PrismaClient({ adapter });
const PORT = process.env.PORT || (desenvolvimento ? 3334 : 3333);

if (!desenvolvimento) app.use(cors());
app.use(express.json());
if (desenvolvimento) registrarCadastros(app, prisma, databaseUrl);

// ==========================================
// 1. HEALTH CHECK (Testar conexão com o Neon)
// ==========================================
app.get('/api/health', async (_req: Request, res: Response) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({
      status: 'ok',
      programa: 'Programa Instrutor Monitor - Senac',
      database: 'Neon PostgreSQL conectado com sucesso',
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Erro ao conectar no banco:', error);
    res.status(500).json({
      status: 'error',
      message: 'Falha ao conectar ao Neon PostgreSQL',
    });
  }
});

// ==========================================
// 2. KPIs DINÂMICOS DO DASHBOARD
// ==========================================
app.get('/api/dashboard/kpis', async (req: Request, res: Response) => {
  try {
    const { local, periodo, risco, forms } = req.query;

    const where: Prisma.EstudanteWhereInput = {};
    if (risco && risco !== 'ALL') {
      where.riscoFalta = risco === 'SEM_REGISTRO' ? null : String(risco);
    }
    if (forms === 'SIM') where.veioPeloForms = true;
    if (forms === 'NÃO') where.veioPeloForms = false;

    if ((local && local !== 'ALL') || (periodo && periodo !== 'ALL')) {
      const turmaWhere: Prisma.TurmaWhereInput = {};
      if (local && local !== 'ALL') {
        turmaWhere.unidade = { nome: String(local) };
      }
      if (periodo && periodo !== 'ALL') {
        turmaWhere.periodo = String(periodo);
      }
      where.turma = turmaWhere;
    }

    const estudantes = await prisma.estudante.findMany({
      where,
      include: {
        oficinas: true,
        avaliacoes: true,
      },
    });

    const total = estudantes.length;
    const formsSim = estudantes.filter((e) => e.veioPeloForms).length;
    const formsNao = total - formsSim;
    const comOficina = estudantes.filter((e) => e.oficinas.length > 0).length;
    const altoRisco = estudantes.filter((e) => e.riscoFalta === 'Alto Risco').length;
    const medioRisco = estudantes.filter((e) => e.riscoFalta === 'Médio Risco').length;
    const baixoRisco = estudantes.filter((e) => e.riscoFalta === 'Baixo Risco').length;
    const comDiagnostica = estudantes.filter((e) => e.avaliacoes.length > 0).length;

    const comFalta = estudantes.filter((e) => e.percentualFalta !== null);
    const mediaFalta =
      comFalta.length > 0
        ? comFalta.reduce((acc, e) => acc + (e.percentualFalta ?? 0), 0) / comFalta.length
        : 0;

    res.json({
      total,
      formsSim,
      formsNao,
      comOficina,
      mediaFalta: Number(mediaFalta.toFixed(2)),
      altoRisco,
      medioRisco,
      baixoRisco,
      comDiagnostica,
    });
  } catch (error) {
    console.error('Erro ao buscar KPIs:', error);
    res.status(500).json({ error: 'Erro interno ao calcular KPIs.' });
  }
});

// ==========================================
// 3. LISTAGEM PAGINADA E FILTRADA DE ESTUDANTES
// ==========================================
app.get('/api/estudantes', async (req: Request, res: Response) => {
  try {
    const {
      search,
      local,
      periodo,
      risco,
      page = '1',
      limit = '30',
    } = req.query;

    const pageNum = Math.max(1, Number(page));
    const take = Math.min(200, Math.max(1, Number(limit)));
    const skip = (pageNum - 1) * take;

    const where: Prisma.EstudanteWhereInput = {};

    if (search) {
      where.OR = [
        { nome: { contains: String(search), mode: 'insensitive' } },
        { turma: { codigo: { contains: String(search), mode: 'insensitive' } } },
        { turma: { sala: { contains: String(search), mode: 'insensitive' } } },
      ];
    }

    if (risco && risco !== 'ALL') {
      where.riscoFalta = risco === 'SEM_REGISTRO' ? null : String(risco);
    }

    if ((local && local !== 'ALL') || (periodo && periodo !== 'ALL')) {
      const turmaWhere: Prisma.TurmaWhereInput = {};
      if (local && local !== 'ALL') {
        turmaWhere.unidade = { nome: String(local) };
      }
      if (periodo && periodo !== 'ALL') {
        turmaWhere.periodo = String(periodo);
      }
      where.turma = turmaWhere;
    }

    const [total, data] = await Promise.all([
      prisma.estudante.count({ where }),
      prisma.estudante.findMany({
        where,
        skip,
        take,
        orderBy: { id: 'asc' },
        include: {
          turma: {
            include: {
              curso: true,
              unidade: true,
            },
          },
          _count: {
            select: {
              competencias: true,
              barreiras: true,
              oficinas: true,
              avaliacoes: true,
            },
          },
        },
      }),
    ]);

    res.json({
      data,
      pagination: {
        total,
        page: pageNum,
        limit: take,
        totalPages: Math.ceil(total / take),
      },
    });
  } catch (error) {
    console.error('Erro ao listar estudantes:', error);
    res.status(500).json({ error: 'Erro interno ao listar estudantes.' });
  }
});

// ==========================================
// 4. PRONTUÁRIO COMPLETO DO ESTUDANTE
// ==========================================
app.get('/api/estudantes/:id', async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (Number.isNaN(id)) {
      res.status(400).json({ error: 'ID inválido.' });
      return;
    }

    const estudante = await prisma.estudante.findUnique({
      where: { id },
      include: {
        turma: {
          include: {
            curso: true,
            unidade: true,
          },
        },
        competencias: { include: { competencia: true } },
        barreiras: { include: { barreira: true } },
        oficinas: { include: { oficina: true } },
        avaliacoes: { orderBy: { criadoEm: 'desc' } },
      },
    });

    if (!estudante) {
      res.status(404).json({ error: 'Estudante não encontrado.' });
      return;
    }

    res.json(estudante);
  } catch (error) {
    console.error('Erro ao buscar prontuário:', error);
    res.status(500).json({ error: 'Erro interno ao buscar prontuário.' });
  }
});

if (desenvolvimento) {
  prisma.$transaction(tx => verificarDesenvolvimento(tx, databaseUrl))
    .then(() => app.listen(Number(PORT), '127.0.0.1', () => {
      console.log(`API de desenvolvimento em http://127.0.0.1:${PORT}`);
    }))
    .catch(async () => {
      console.error('Falha ao validar o banco de desenvolvimento. Confira .env.development.');
      await prisma.$disconnect();
      process.exitCode = 1;
    });
} else {
  app.listen(Number(PORT), () => console.log(`API de consultas em http://localhost:${PORT}`));
}
