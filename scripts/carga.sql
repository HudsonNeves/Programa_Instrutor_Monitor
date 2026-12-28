ALTER TABLE "Estudante" ALTER COLUMN "veioPeloForms" DROP NOT NULL,
  ALTER COLUMN "veioPeloForms" DROP DEFAULT,
  ADD CONSTRAINT faixa_falta CHECK ("percentualFalta" BETWEEN 0 AND 100);

CREATE TABLE "OrigemPim" (
  linha int PRIMARY KEY, "estudanteId" int UNIQUE NOT NULL REFERENCES "Estudante",
  codigo text NOT NULL, instrutor text, dias text, questionario boolean,
  atividade text, situacao text, evidencia text, data date, horario text
);
INSERT INTO "Unidade"(nome) SELECT DISTINCT unidade FROM entrada;
INSERT INTO "Curso"(nome) SELECT DISTINCT curso FROM entrada;
INSERT INTO "Turma"(codigo,periodo,"unidadeId","cursoId")
  SELECT DISTINCT e.turma,e.periodo,u.id,c.id FROM entrada e
  JOIN "Unidade" u ON u.nome=e.unidade JOIN "Curso" c ON c.nome=e.curso;
INSERT INTO "Estudante"(id,nome,"percentualFalta","turmaId")
  SELECT linha,e.nome,falta,t.id FROM entrada e JOIN "Turma" t ON t.codigo=e.turma;
SELECT setval(pg_get_serial_sequence('"Estudante"', 'id'),max(id)) FROM "Estudante";
INSERT INTO "OrigemPim"
  SELECT linha,linha,codigo,instrutor,dias,questionario,atividade,situacao,evidencia,data,horario FROM entrada;
INSERT INTO "Avaliacao"("estudanteId",tipo,observacao,"criadoEm")
  SELECT linha,'Diagnóstica',relato,data FROM entrada WHERE relato IS NOT NULL;
INSERT INTO "Competencia"(nome) SELECT DISTINCT unnest(competencias) FROM entrada;
INSERT INTO "Barreira"(nome) SELECT DISTINCT unnest(barreiras) FROM entrada;
INSERT INTO "Oficina"(nome) SELECT DISTINCT unnest(oficinas) FROM entrada;
INSERT INTO "EstudanteCompetencia" SELECT e.linha,c.id FROM entrada e JOIN "Competencia" c ON c.nome=ANY(e.competencias);
INSERT INTO "EstudanteBarreira" SELECT e.linha,b.id FROM entrada e JOIN "Barreira" b ON b.nome=ANY(e.barreiras);
INSERT INTO "EstudanteOficina" SELECT e.linha,o.id FROM entrada e JOIN "Oficina" o ON o.nome=ANY(e.oficinas);
REVOKE ALL ON ALL TABLES IN SCHEMA pim_202612 FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA pim_202612 FROM PUBLIC;
