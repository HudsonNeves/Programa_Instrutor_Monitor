# Programa Instrutor Monitor

API REST para acompanhamento pedagógico de estudantes do Senac, desenvolvida com **TypeScript, Node.js, Express, Prisma e PostgreSQL**.

## Painel em React

Na raiz do projeto, execute `npm --prefix frontend ci` e `npm --prefix frontend run dev`. Abra [o painel local](http://127.0.0.1:5173) e escolha **Explorar demonstração** para testar os filtros com 375 estudantes fictícios. O Vite encaminha as requisições de login para a API de cadastros em 127.0.0.1:3334. Inicie essa API separadamente para testar contas de desenvolvimento.

Para usar a interface com outra base, execute `npm --prefix frontend run build` e inicie o modo de API desejado a partir da raiz. O Express serve a interface no próprio endereço da API. Para o [modo PIM](PIM.md), use `npm run pim:consultas` e abra [a porta 3335](http://127.0.0.1:3335) com a conta individual desse ambiente. O token fica apenas em memória. Recarregar a página exige novo login.

O painel carrega a base autorizada em lotes de 200 por `GET /api/dashboard/base`, sem relatos. Os filtros e gráficos trabalham sobre os registros carregados no login. A participação corresponde a pelo menos uma oficina ou avaliação diagnóstica. A média ignora faltas sem registro. O cronograma considera a última avaliação diagnóstica disponível por estudante. Os alertas de 20% e 25% seguem a referência visual. Monitores consultam apenas indicadores agregados. A interface oferece CSV para administrador, coordenador e demonstração. O arquivo pode conter dados pessoais e deve ficar em local autorizado.

Execute `npm --prefix frontend test` para conferir a interface em DOM simulado. Os testes de autorização das rotas fazem parte de `npm test` na raiz.

## Autoria e responsabilidades

**Joelma Aparecida Leite** idealizou o Programa Instrutor Monitor como um sistema de apoio ao acompanhamento pedagógico dos estudantes.

**[Hudson Neves](https://github.com/HudsonNeves)** foi responsável pelo desenho da arquitetura, pela modelagem do banco de dados e pelo desenvolvimento e implementação do sistema. Seu trabalho inclui a estruturação da API REST, as consultas aos prontuários e as regras de cálculo dos indicadores.

## Como a API apoia a equipe pedagógica

Quais estudantes do período da manhã estão em alto risco de faltas? De quais oficinas eles já participaram? A API permite consultar os indicadores por unidade e período, localizar os estudantes desse grupo e abrir cada prontuário para conhecer as competências, as barreiras e as avaliações registradas.

O projeto oferece consultas locais e cadastros em desenvolvimento. A classificação de risco vem do cadastro do estudante. Para a carga de dezembro de 2026, use o [modo de consulta restrita](PIM.md).

## Tecnologias e ferramentas

| Área | Tecnologias | Uso no projeto |
| --- | --- | --- |
| Linguagens | TypeScript 6 e SQL | Tipagem estrita da aplicação, definição das tabelas e consultas ao banco |
| Servidor HTTP | Node.js 24 e Express 5 | Execução da API, roteamento das requisições e respostas em JSON |
| Banco de dados | PostgreSQL | Armazenamento de turmas, estudantes, vínculos pedagógicos e avaliações |
| Modelagem e acesso a dados | Prisma ORM 7, Prisma Client e Prisma Migrate | Definição das relações, consultas tipadas e versionamento do esquema do banco |
| Conexão com PostgreSQL | `@prisma/adapter-pg` e `pg` | Integração do Prisma Client com o PostgreSQL local ou hospedado no Neon |
| Configuração e validação | `dotenv` e `zod` | Leitura de configuração e validação das requisições |
| Desenvolvimento | npm, `tsx`, `tsc` e pacotes `@types` | Instalação das dependências, reinício automático da API durante o desenvolvimento e verificação de tipos |
| Versionamento | Git e GitHub | Histórico do código, das migrações e da documentação |

Todos os modos exigem [login individual](ACESSO.md). As senhas usam bcrypt e as sessões são revogáveis. A API mantém contas e auditoria em SQLite local, separado do PostgreSQL pedagógico.

## Exemplo de acompanhamento

Imagine uma turma com três estudantes. Dois têm percentuais de falta registrados de 10% e 30%. O terceiro ainda não tem registro. A API calcula a média sobre os dois valores disponíveis, preservando a diferença entre um dado ausente e uma frequência sem faltas.

```http
GET /api/dashboard/kpis?periodo=Manha
```

Com os [dados de demonstração](#dados-de-demonstracao), a API retorna o resultado abaixo.

```json
{
  "total": 3,
  "formsSim": 2,
  "formsNao": 1,
  "formsSemRegistro": 0,
  "comOficina": 1,
  "mediaFalta": 20,
  "altoRisco": 1,
  "medioRisco": 0,
  "baixoRisco": 1,
  "comDiagnostica": 2
}
```

Para identificar quem precisa de acompanhamento, consulte [os estudantes em alto risco](http://127.0.0.1:3334/api/estudantes?periodo=Manha&risco=Alto%20Risco). Use o `id` retornado em `GET /api/estudantes/:id` para consultar o prontuário individual.

## Decisões técnicas

- **O painel calcula os dez indicadores em uma consulta SQL.** A [consulta parametrizada](indicadores.ts) aplica os filtros e a turma autorizada antes de agregar. Várias avaliações diagnósticas ou oficinas do mesmo estudante contam uma vez em cada indicador.

- **Lista e prontuário têm níveis de detalhe diferentes.** A listagem traz os dados da turma e a quantidade de vínculos por estudante. A consulta individual carrega os registros relacionados e ordena as avaliações da mais recente para a mais antiga.
- **O banco evita vínculos duplicados.** Chaves primárias compostas impedem que uma mesma oficina, competência ou barreira seja associada duas vezes ao mesmo estudante.
- **A paginação segue uma ordem estável.** A consulta ordena os estudantes por ID e retorna 30 registros por padrão, com limite de 200 por página.

O [modelo de dados](prisma/schema.prisma) define as relações e os índices por turma, risco e estudante avaliado. O [servidor](server.ts) registra as [consultas](consultas.ts) e os [cadastros](cadastros.ts) de acordo com o modo selecionado.

## Execução local

Use Node.js 24, npm e um banco PostgreSQL vazio dedicado ao desenvolvimento. Os modos padrão e de cadastros são locais e devem conter apenas dados fictícios. A API escuta em 127.0.0.1 e não libera CORS.

```sh
git clone https://github.com/HudsonNeves/Programa_Instrutor_Monitor.git
cd Programa_Instrutor_Monitor
npm ci
```

Crie um arquivo `.env` na raiz e ajuste as credenciais e o nome do banco para o seu ambiente.

```dotenv
DATABASE_URL="postgresql://usuario:senha@localhost:5432/instrutor_monitor"
PORT=3333
```

Gere o cliente Prisma, aplique a migração ao banco de desenvolvimento e inicie a API.

```sh
npm run db:generate
npx prisma migrate deploy
npm run acesso:admin -- --email=admin@example.org
npm run dev
```

Substitua o e-mail pelo seu e execute a criação somente uma vez. [Faça login](ACESSO.md) e envie o token em `GET /api/health`. O campo `status` deve retornar `ok` após a execução de `SELECT 1`. A migração cria as tabelas vazias.

<a id="dados-de-demonstracao"></a>

### Dados de demonstração

O [seed](prisma/seed.ts) preenche as 11 tabelas em uma transação. Ele usa um banco vazio com a migração aplicada. Se já houver cadastros, a execução termina sem modificar os dados.

Crie `.env.development` na raiz. Use a conexão da branch de desenvolvimento e o ID dessa mesma branch. Para PostgreSQL local, basta a primeira variável.

```dotenv
DATABASE_URL="postgresql://usuario:senha@localhost:5432/instrutor_monitor"
NEON_DEV_BRANCH_ID="br-id-da-branch-de-desenvolvimento"
PORT=3334
```

Execute os comandos abaixo em um terminal sem `DATABASE_URL` previamente exportada e com a porta 3334 livre. O seed e o servidor de desenvolvimento conferem o ID da branch e bloqueiam a produção deste projeto.

```sh
npm run db:seed
npm run acesso:admin -- --development --email=admin@example.org
npm run dev:cadastros
```

A turma DEMO-01 tem três estudantes. O Estudante A possui uma competência. O Estudante B participa de uma oficina e tem uma barreira registrada. Ambos têm avaliação diagnóstica. O Estudante C ainda não tem classificação de risco. Confira o [painel](http://127.0.0.1:3334/api/dashboard/kpis) e a [lista sem classificação](http://127.0.0.1:3334/api/estudantes?risco=SEM_REGISTRO).

## Cadastros em desenvolvimento

Use o Thunder Client em `http://127.0.0.1:3334` com corpo JSON e [token individual de cadastros](ACESSO.md). Os links de exemplo deste documento precisam do cabeçalho de autorização. O comando `npm start` mantém apenas as consultas pedagógicas na porta configurada pelo `.env`.

| Rota | Exemplo de corpo JSON |
| --- | --- |
| `POST /api/unidades` | `{"nome":"Unidade Teste API"}` |
| `POST /api/cursos` | `{"nome":"Curso Teste API"}` |
| `POST /api/turmas` | `{"codigo":"API-01","unidadeId":2,"cursoId":2,"periodo":"Tarde","sala":"Sala 02"}` |
| `POST /api/estudantes` | `{"nome":"Estudante Teste","turmaId":1,"percentualFalta":10,"oficinas":[1]}` |
| `POST /api/avaliacoes` | `{"estudanteId":1,"tipo":"Diagnóstica","observacao":"Exemplo fictício"}` |

Unidades, cursos, turmas, competências (`competencias`), barreiras e oficinas aceitam GET e POST na coleção e PATCH por ID. Os três últimos catálogos recebem o campo `nome`. DELETE por ID existe apenas para unidades, cursos e turmas sem dependências. A API retorna 409 quando há vínculos.

No POST de estudante, as listas opcionais `competencias`, `barreiras` e `oficinas` recebem IDs sem repetições. O PATCH de estudante altera só campos simples. O percentual vai de 0 a 100. Os valores de risco aceitos são Alto Risco, Médio Risco, Baixo Risco e null.

Use na turma os IDs devolvidos pelos dois primeiros cadastros. Cada criação retorna 201. Um nome ou código repetido retorna 409. Campos inválidos retornam 400 e referências inexistentes retornam 422. Confira os vínculos no SQL Editor da mesma branch com [esta consulta](tests/cadastros.sql).

## Referência da API

| Método e rota | Finalidade | Parâmetros |
| --- | --- | --- |
| `GET /api/health` | Verificar a conexão com o banco | Nenhum |
| `GET /api/dashboard/kpis` | Calcular indicadores do grupo selecionado | `local`, `periodo`, `risco`, `forms` |
| `GET /api/estudantes` | Buscar por nome, código da turma ou sala | `search`, `local`, `periodo`, `risco`, `page`, `limit` |
| `GET /api/estudantes/:id` | Consultar um prontuário | ID do estudante no caminho |

O filtro `local` corresponde ao nome da unidade. Use `risco=SEM_REGISTRO` para encontrar estudantes sem classificação. Lista e painel aceitam `forms=SIM`, `forms=NÃO` ou `forms=SEM_REGISTRO`. Apenas avaliações do tipo `Diagnóstica` contam no indicador. IDs, páginas e limites precisam ser inteiros positivos.

## Verificação e próximos passos

Execute `npm run bench:painel` com a porta local 55439 livre para comparar o cálculo anterior e o atual em PGlite. O teste confere os resultados e o número de consultas SELECT. A medição usa 5.000 estudantes fictícios e mostra a mediana de 20 execuções por versão, sem HTTP ou conexão ao Neon.

`npm test` verifica os tipos e executa os testes de integração em PGlite com dados fictícios. `npm run db:validate` valida o esquema Prisma. A [pipeline](.github/workflows/backend.yml) usa apenas a base temporária.

Antes do uso em rede, definir identidade de matrícula, centralização das contas, proteção do transporte e regras de retenção de histórico.
