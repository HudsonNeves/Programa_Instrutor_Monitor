-- Execute no mesmo banco configurado na API. Todas as consultas são de leitura.
BEGIN READ ONLY;

-- 1. Disponibilidade
SELECT 1 AS conexao;

-- 2 a 5. Cada linha corresponde a uma chamada do painel.
WITH base AS (
  SELECT e.*,
    EXISTS (SELECT 1 FROM "EstudanteOficina" o WHERE o."estudanteId" = e.id) AS oficina,
    EXISTS (SELECT 1 FROM "Avaliacao" a WHERE a."estudanteId" = e.id AND a.tipo = 'Diagnóstica') AS avaliado
  FROM "Estudante" e
)
SELECT f.caso, count(e.id) AS total,
  count(*) FILTER (WHERE e."veioPeloForms") AS "formsSim",
  count(*) FILTER (WHERE NOT e."veioPeloForms") AS "formsNao",
  count(*) FILTER (WHERE e.id IS NOT NULL AND e."veioPeloForms" IS NULL) AS "formsSemRegistro",
  count(*) FILTER (WHERE e.oficina) AS "comOficina",
  coalesce(round(avg(e."percentualFalta")::numeric, 2), 0) AS "mediaFalta",
  count(*) FILTER (WHERE e."riscoFalta" = 'Alto Risco') AS "altoRisco",
  count(*) FILTER (WHERE e."riscoFalta" = 'Médio Risco') AS "medioRisco",
  count(*) FILTER (WHERE e."riscoFalta" = 'Baixo Risco') AS "baixoRisco",
  count(*) FILTER (WHERE e.avaliado) AS "comDiagnostica"
FROM (VALUES ('2. Todos'), ('3. SIM'), ('4. NÃO'), ('5. Alto Risco')) f(caso)
LEFT JOIN base e ON CASE f.caso
  WHEN '2. Todos' THEN true
  WHEN '3. SIM' THEN e."veioPeloForms"
  WHEN '4. NÃO' THEN NOT e."veioPeloForms"
  ELSE e."riscoFalta" = 'Alto Risco' END
GROUP BY f.caso ORDER BY f.caso;

-- 6 a 11. Quantidade de itens na página e totais dos filtros.
SELECT count(*) AS total,
  least(count(*), 30) AS pagina_padrao,
  least(greatest(count(*) - 1, 0), 1) AS segunda_pagina_limite_um,
  count(*) FILTER (WHERE e."riscoFalta" IS NULL) AS sem_risco,
  count(*) FILTER (WHERE e.nome ILIKE '%demo-01%' OR t.codigo ILIKE '%demo-01%'
    OR t.sala ILIKE '%demo-01%') AS busca,
  count(*) FILTER (WHERE u.nome = 'Unidade Demo' AND t.periodo = 'Manha') AS unidade_periodo,
  least(count(*), 200) AS pagina_limite_maximo
FROM "Estudante" e JOIN "Turma" t ON t.id = e."turmaId"
JOIN "Unidade" u ON u.id = t."unidadeId";

-- 12. A API rejeita o ID não numérico antes de consultar o banco.
-- 13 e 14. A existência do ID determina a resposta 200 ou 404.
SELECT EXISTS (SELECT 1 FROM "Estudante" WHERE id = 2147483647) AS id_maximo,
       EXISTS (SELECT 1 FROM "Estudante" WHERE id = 1) AS primeiro_id;

ROLLBACK;
