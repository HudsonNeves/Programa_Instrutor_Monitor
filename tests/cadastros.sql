-- Selecione development e neondb no SQL Editor do Neon.
SELECT current_setting('neon.branch_id', true) AS branch_id, current_database() AS banco;

SELECT t.id AS turma_id, t.codigo, t.periodo, t.sala,
       u.id AS unidade_id, u.nome AS unidade,
       c.id AS curso_id, c.nome AS curso
FROM "Turma" t
JOIN "Unidade" u ON u.id = t."unidadeId"
JOIN "Curso" c ON c.id = t."cursoId"
ORDER BY t.id;
