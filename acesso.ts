import express, { Express, RequestHandler, Response } from 'express';
import type { PrismaClient } from '@prisma/client';
import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import bcrypt from 'bcrypt';
import { z } from 'zod';

const email = z.string().trim().toLowerCase().pipe(z.email().max(254));
const senha = z.string().min(15).refine(s=>Buffer.byteLength(s)<=72 && !s.includes('\0') && !!s.trim());
const credenciais = z.strictObject({email,senha});
const perfil = z.enum(['ADMIN','COORDENADOR','INSTRUTOR','MONITOR']);
const vinculo = z.strictObject({perfil, turmaId:z.int().positive().max(2147483647).optional()})
  .refine(u=>['INSTRUTOR','MONITOR'].includes(u.perfil) === (u.turmaId !== undefined));
const conta = vinculo.safeExtend({email,senha});
type Usuario = { id:number; email:string; perfil:z.infer<typeof perfil>; turmaId:number|null };
const resumo = (valor:string)=>createHash('sha256').update(valor).digest('hex');
const duracao = 8*60*60*1000;

export function permitir(...perfis: Usuario['perfil'][]):RequestHandler {
  return (_req,res,next)=>{
    if (!perfis.includes(res.locals.usuario.perfil)) return res.sendStatus(403);
    next();
  };
}

export function escopo(res:Response) {
  const {turmaId} = res.locals.usuario as Usuario;
  return turmaId === null ? {} : {turmaId};
}

export class Acesso {
  private db: DatabaseSync;
  private tentativas:number[] = [];
  private substituta = bcrypt.hash(randomBytes(32).toString('hex'),12);

  constructor(destino:URL, modo:string) {
    mkdirSync('.acesso',{recursive:true,mode:0o700});
    const banco = resumo(destino.host+destino.pathname+'?'+(destino.searchParams.get('schema') ?? 'public'));
    this.db = new DatabaseSync('.acesso/'+modo+'-'+banco+'.sqlite');
    this.db.exec(`
      PRAGMA busy_timeout=3000;
      CREATE TABLE IF NOT EXISTS usuario (
        id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, senha TEXT NOT NULL,
        perfil TEXT NOT NULL CHECK(perfil IN ('ADMIN','COORDENADOR','INSTRUTOR','MONITOR')),
        turmaId INTEGER, ativo INTEGER NOT NULL DEFAULT 1,
        CHECK ((perfil IN ('INSTRUTOR','MONITOR')) = (turmaId IS NOT NULL))
      );
      CREATE TABLE IF NOT EXISTS sessao (
        hash TEXT PRIMARY KEY, usuarioId INTEGER NOT NULL REFERENCES usuario(id), expira INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS auditoria (
        id INTEGER PRIMARY KEY, data TEXT DEFAULT CURRENT_TIMESTAMP,
        usuarioId INTEGER, metodo TEXT, rota TEXT, alvo INTEGER, status INTEGER
      );
    `);
  }

  async primeiroAdmin(valor?:string) {
    const login = email.parse(valor);
    const segredo = randomBytes(24).toString('base64url');
    const hash = await bcrypt.hash(segredo,12);
    const resultado = this.db.prepare(`INSERT INTO usuario(email,senha,perfil)
      SELECT ?,?,'ADMIN' WHERE NOT EXISTS (SELECT 1 FROM usuario)`).run(login,hash);
    if (!resultado.changes) throw Error('Já inicializado');
    console.log('Senha inicial do administrador (guarde em local seguro): '+segredo);
  }

  registrar(app:Express, prisma:PrismaClient) {
    const db = this.db;
    app.use((req,res,next)=>{
      res.set('Cache-Control','no-store');
      const {origin,host} = req.headers;
      if (!['127.0.0.1','localhost'].includes(req.hostname) ||
          (origin !== undefined && origin !== 'http://'+host)) return res.sendStatus(403);
      next();
    });
    app.use(express.json({limit:'64kb'}));
    app.use((req,res,next)=>{
      res.once('finish',()=>{
        // Somente rotas conhecidas e IDs numéricos. Nunca registrar busca, corpo ou token.
        const alvo = res.locals.alvo ?? req.params?.id;
        try {
          db.prepare('INSERT INTO auditoria(usuarioId,metodo,rota,alvo,status) VALUES (?,?,?,?,?)')
            .run(res.locals.usuario?.id ?? null,req.method,req.route?.path ?? 'acesso',
              /^\d{1,10}$/.test(String(alvo)) ? Number(alvo) : null,res.statusCode);
        } catch { console.error('Falha ao gravar auditoria local.'); }
      });
      next();
    });
    app.post('/api/auth/login',async (req,res)=>{
      const dados = credenciais.safeParse(req.body);
      if (!dados.success) return res.sendStatus(401);
      const agora = Date.now();
      this.tentativas = this.tentativas.filter(t=>t>agora-60000);
      if (this.tentativas.length>=20) return res.sendStatus(429);
      this.tentativas.push(agora);
      const usuario = db.prepare('SELECT id,senha FROM usuario WHERE email=? AND ativo=1')
        .get(dados.data.email);
      const ok = await bcrypt.compare(dados.data.senha,usuario ? String(usuario.senha) : await this.substituta);
      if (!ok || !usuario) return res.sendStatus(401);
      const token = randomBytes(32).toString('hex');
      const expira = Date.now()+duracao;
      db.prepare('DELETE FROM sessao WHERE expira<=?').run(Date.now());
      const insercao = db.prepare(`INSERT INTO sessao(hash,usuarioId,expira)
        SELECT ?,id,? FROM usuario WHERE id=? AND ativo=1 AND senha=?`)
        .run(resumo(token),expira,usuario.id,usuario.senha);
      if (!insercao.changes) return res.sendStatus(401);
      res.locals.usuario = usuario;
      res.json({token,expiraEm:new Date(expira)});
    });
    app.use((req,res,next)=>{
      const token = /^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization ?? '')?.[1];
      if (!token) return res.sendStatus(401);
      res.locals.hash = resumo(token);
      const usuario = db.prepare(`SELECT u.id,u.email,u.perfil,u.turmaId FROM usuario u
        JOIN sessao s ON s.usuarioId=u.id WHERE s.hash=? AND s.expira>? AND u.ativo=1`)
        .get(res.locals.hash,Date.now());
      if (!usuario) return res.sendStatus(401);
      res.locals.usuario = usuario;
      next();
    });
    app.get('/api/auth/me',(_req,res)=>res.json(res.locals.usuario));
    app.patch('/api/auth/senha',async (req,res)=>{
      const dados = z.strictObject({atual:senha,nova:senha}).safeParse(req.body);
      if (!dados.success) return res.sendStatus(400);
      const id = res.locals.usuario.id;
      const anterior = db.prepare('SELECT senha FROM usuario WHERE id=?').get(id);
      if (!anterior || !await bcrypt.compare(dados.data.atual,String(anterior.senha))) return res.sendStatus(401);
      const hash = await bcrypt.hash(dados.data.nova,12);
      const alterada = db.prepare('UPDATE usuario SET senha=? WHERE id=? AND senha=? AND ativo=1')
        .run(hash,id,anterior.senha);
      if (!alterada.changes) return res.sendStatus(409);
      db.prepare('DELETE FROM sessao WHERE usuarioId=?').run(id);
      res.sendStatus(204);
    });
    app.post('/api/auth/logout',(_req,res)=>{
      db.prepare('DELETE FROM sessao WHERE hash=?').run(res.locals.hash);
      res.sendStatus(204);
    });
    const admin = permitir('ADMIN');
    app.get('/api/usuarios',admin,(_req,res)=>{
      res.json(db.prepare('SELECT id,email,perfil,turmaId,ativo FROM usuario ORDER BY id').all());
    });
    app.post('/api/usuarios',admin,async (req,res)=>{
      const dados = conta.safeParse(req.body);
      if (!dados.success) return res.sendStatus(400);
      const {email,senha,perfil,turmaId} = dados.data;
      if (turmaId && !await prisma.turma.findUnique({where:{id:turmaId},select:{id:true}})) return res.sendStatus(422);
      const hash = await bcrypt.hash(senha,12);
      const resultado = db.prepare(`INSERT INTO usuario(email,senha,perfil,turmaId)
        VALUES (?,?,?,?) ON CONFLICT(email) DO NOTHING`).run(email,hash,perfil,turmaId ?? null);
      if (!resultado.changes) return res.sendStatus(409);
      res.locals.alvo = resultado.lastInsertRowid;
      res.status(201).json({id:resultado.lastInsertRowid,email,perfil,turmaId});
    });
    app.patch('/api/usuarios/:id',admin,async (req,res)=>{
      const dados = z.union([vinculo,z.strictObject({ativo:z.boolean()}),z.strictObject({senha})])
        .safeParse(req.body);
      const id = Number(req.params.id);
      res.locals.alvo = id;
      if (!dados.success || !Number.isSafeInteger(id) || id<1) return res.sendStatus(400);
      const ajuste = dados.data;
      if (id===res.locals.usuario.id && !('senha' in ajuste)) return res.sendStatus(403);
      let alterados;
      if ('perfil' in ajuste) {
        const {perfil,turmaId} = ajuste;
        if (turmaId && !await prisma.turma.findUnique({where:{id:turmaId},select:{id:true}})) return res.sendStatus(422);
        alterados = db.prepare('UPDATE usuario SET perfil=?,turmaId=? WHERE id=?').run(perfil,turmaId ?? null,id);
      } else if ('ativo' in ajuste) {
        alterados = db.prepare('UPDATE usuario SET ativo=? WHERE id=?').run(Number(ajuste.ativo),id);
      } else {
        const hash = await bcrypt.hash(ajuste.senha,12);
        alterados = db.prepare('UPDATE usuario SET senha=? WHERE id=?').run(hash,id);
      }
      if (!alterados.changes) return res.sendStatus(404);
      db.prepare('DELETE FROM sessao WHERE usuarioId=?').run(id);
      res.sendStatus(204);
    });
    app.get('/api/auditoria',admin,(_req,res)=>{
      res.json(db.prepare('SELECT * FROM auditoria ORDER BY id DESC LIMIT 200').all());
    });
  }
}
