import type { Express } from 'express';
import type { Prisma, PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { DestinoBloqueado, verificarDesenvolvimento } from './prisma/development';

const texto = z.string().trim().min(1).max(150);
const id = z.number().int().positive().max(2147483647);
const cadastro = z.strictObject({ nome: texto });
const turma = z.strictObject({
  codigo: texto, unidadeId: id, cursoId: id,
  periodo: texto.optional(), sala: texto.optional(),
});

export function registrarCadastros(app: Express, prisma: PrismaClient, url: string) {
  function post<T>(rota: string, schema: z.ZodType<T>,
    inserir: (tx: Prisma.TransactionClient, dados: T) => Promise<unknown>) {
    app.post(rota, async (req, res) => {
      if (req.headers.origin || !['localhost', '127.0.0.1'].includes(req.hostname)) {
        return res.status(403).json({ error: 'Use um cliente HTTP local.' });
      }
      const dados = schema.safeParse(req.body);
      if (!dados.success) {
        return res.status(400).json({ error: 'Dados inválidos.', campos: dados.error.issues.map(i => i.path) });
      }
      try {
        const registro = await prisma.$transaction(async tx => {
          await verificarDesenvolvimento(tx, url);
          return inserir(tx, dados.data);
        });
        return res.status(201).json(registro);
      } catch (error) {
        if (error instanceof DestinoBloqueado) return res.status(403).json({ error: error.message });
        if (error instanceof Error && 'code' in error) {
          if (error.code === 'P2002') return res.status(409).json({ error: 'Cadastro já existente.' });
          if (error.code === 'P2003') return res.status(422).json({ error: 'Unidade ou curso inexistente.' });
        }
        return res.status(500).json({ error: 'Falha ao salvar o cadastro.' });
      }
    });
  }
  post('/api/unidades', cadastro, (tx, data) => tx.unidade.create({ data }));
  post('/api/cursos', cadastro, (tx, data) => tx.curso.create({ data }));
  post('/api/turmas', turma, (tx, data) => tx.turma.create({ data }));
}
