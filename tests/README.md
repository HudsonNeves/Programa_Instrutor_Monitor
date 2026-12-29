# Conferência das consultas da API

1. Na raiz do projeto, execute `npm run dev:cadastros` com a porta 3334 e o banco de teste configurado no `.env.development`.
2. No Thunder Client, importe [a coleção](thunder-collection.json), [faça login](../ACESSO.md) como administrador ou coordenador e configure o Bearer da coleção com a sessão individual, sem exportar o segredo. Execute a pasta **Consultas e erros**. As requisições usam `http://127.0.0.1:3334`.
3. No SQL Editor do Neon, selecione a mesma branch e o mesmo banco da API. Execute [conferencia.sql](conferencia.sql) por inteiro. O script usa uma transação somente leitura.
4. Compare os indicadores e a paginação com os resultados abaixo. Execute a segunda pasta apenas em um banco de demonstração com o estudante de ID 1.

| Caso | GET em /api | Banco vazio | Banco novo com os [dados do README](../README.md#dados-de-demonstracao) |
| --- | --- | --- | --- |
| 1 | `/health` | 200, status ok | 200, status ok |
| 2 | `/dashboard/kpis` | 200, indicadores zerados | 200, total 3, média 20 |
| 3 | `/dashboard/kpis?forms=SIM` | 200, total 0 | 200, total 2 |
| 4 | `/dashboard/kpis?forms=NÃO` | 200, total 0 | 200, total 1 |
| 5 | `/dashboard/kpis?risco=Alto%20Risco` | 200, total 0 | 200, total 1 |
| 6 | `/estudantes` | 200, lista vazia | 200, 3 itens |
| 7 | `/estudantes?page=2&limit=1` | 200, lista vazia | 200, Estudante B |
| 8 | `/estudantes?risco=SEM_REGISTRO` | 200, lista vazia | 200, Estudante C |
| 9 | `/estudantes?search=demo-01` | 200, lista vazia | 200, 3 itens |
| 10 | `/estudantes?local=Unidade%20Demo&periodo=Manha` | 200, lista vazia | 200, 3 itens |
| 11 | `/estudantes?limit=201` | 200, limite 200 | 200, limite 200 |
| 12 | `/estudantes/abc` | 400 | 400 |
| 13 | `/estudantes/2147483647` | 404 | 404 |
| 14 | `/estudantes/1` | 404, pular a segunda pasta | 200, Estudante A |

A coleção verifica códigos HTTP e alguns campos JSON. A conferência dos demais valores é manual. No caso 13, confirme que o ID está ausente. O caso 12 termina na validação da API, sem consulta ao banco.
