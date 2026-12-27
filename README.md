# Programa Instrutor Monitor

API REST para acompanhamento pedagógico de estudantes do Senac, desenvolvida com **TypeScript, Node.js, Express, Prisma e PostgreSQL**.

## Autoria e responsabilidades

**Joelma Aparecida Leite** idealizou o Programa Instrutor Monitor como um sistema de apoio ao acompanhamento pedagógico dos estudantes.

**[Hudson Neves](https://github.com/HudsonNeves)** foi responsável pelo desenho da arquitetura, pela modelagem do banco de dados e pelo desenvolvimento e implementação do sistema. Seu trabalho inclui a estruturação da API REST, as consultas aos prontuários e as regras de cálculo dos indicadores.

## Como a API apoia a equipe pedagógica

Quais estudantes do período da manhã estão em alto risco de faltas? De quais oficinas eles já participaram? A API permite consultar os indicadores por unidade e período, localizar os estudantes desse grupo e abrir cada prontuário para conhecer as competências, as barreiras e as avaliações registradas.

O projeto está em desenvolvimento. A versão atual oferece quatro rotas de leitura e uma migração para criar o banco de dados. A classificação de risco vem do cadastro do estudante.

## Tecnologias e ferramentas

| Área | Tecnologias | Uso no projeto |
| --- | --- | --- |
| Linguagens | TypeScript 6 e SQL | Tipagem estrita da aplicação, definição das tabelas e consultas ao banco |
| Servidor HTTP | Node.js 24 e Express 5 | Execução da API, roteamento das requisições e respostas em JSON |
| Banco de dados | PostgreSQL | Armazenamento de turmas, estudantes, vínculos pedagógicos e avaliações |
| Modelagem e acesso a dados | Prisma ORM 7, Prisma Client e Prisma Migrate | Definição das relações, consultas tipadas e versionamento do esquema do banco |
| Conexão com PostgreSQL | `@prisma/adapter-pg` e `pg` | Integração do Prisma Client com o PostgreSQL local ou hospedado no Neon |
| Configuração | `dotenv` e `cors` | Leitura das variáveis de ambiente e configuração de requisições entre origens |
| Desenvolvimento | npm, `tsx`, `tsc` e pacotes `@types` | Instalação das dependências, reinício automático da API durante o desenvolvimento e verificação de tipos |
| Versionamento | Git e GitHub | Histórico do código, das migrações e da documentação |

O [package.json](package.json) também inclui `bcrypt`, `jsonwebtoken` e `zod`. A versão atual ainda não usa essas bibliotecas nas rotas. O [package-lock.json](package-lock.json) registra as versões exatas das dependências.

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
  "comOficina": 0,
  "mediaFalta": 20,
  "altoRisco": 1,
  "medioRisco": 0,
  "baixoRisco": 1,
  "comDiagnostica": 0
}
```

Para identificar quem precisa de acompanhamento, consulte [os estudantes em alto risco](http://localhost:3333/api/estudantes?periodo=Manha&risco=Alto%20Risco). Use o `id` retornado em `GET /api/estudantes/:id` para consultar o prontuário individual.

## Decisões técnicas

- **Lista e prontuário têm níveis de detalhe diferentes.** A listagem traz os dados da turma e a quantidade de vínculos por estudante. A consulta individual carrega os registros relacionados e ordena as avaliações da mais recente para a mais antiga.
- **O banco evita vínculos duplicados.** Chaves primárias compostas impedem que uma mesma oficina, competência ou barreira seja associada duas vezes ao mesmo estudante.
- **A paginação segue uma ordem estável.** A consulta ordena os estudantes por ID e retorna 30 registros por padrão, com limite de 200 por página.

O [modelo de dados](prisma/schema.prisma) define as relações e os índices por turma, risco e estudante avaliado. As [rotas e regras de cálculo](server.ts) estão concentradas em um único arquivo nesta versão.

## Execução local

Use Node.js 24, npm e um banco PostgreSQL vazio dedicado ao desenvolvimento. A API ainda não exige autenticação. Mantenha o ambiente isolado e use apenas dados de demonstração.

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
npm run dev
```

Abra [GET /api/health](http://localhost:3333/api/health). O campo `status` deve retornar `ok` após a execução de `SELECT 1`. A migração cria as tabelas vazias.

<a id="dados-de-demonstracao"></a>
<details>
<summary><strong>Dados de demonstração</strong> · SQL para reproduzir o exemplo</summary>

Execute o bloco uma vez no banco vazio após a migração. O exemplo inclui diferentes classificações de risco para testar os filtros.

```sql
WITH unidade AS (
  INSERT INTO "Unidade" (nome) VALUES ('Unidade Demo') RETURNING id
), curso AS (
  INSERT INTO "Curso" (nome) VALUES ('Informática') RETURNING id
), turma AS (
  INSERT INTO "Turma" (codigo, periodo, "unidadeId", "cursoId")
  SELECT 'DEMO-01', 'Manha', unidade.id, curso.id FROM unidade CROSS JOIN curso
  RETURNING id
)
INSERT INTO "Estudante" (nome, "veioPeloForms", "riscoFalta", "percentualFalta", "turmaId")
SELECT e.nome, e.forms, e.risco, e.faltas, turma.id
FROM turma CROSS JOIN (VALUES
  ('Estudante A', true,  'Baixo Risco', 10),
  ('Estudante B', true,  'Alto Risco',  30),
  ('Estudante C', false, NULL,          NULL)
) AS e(nome, forms, risco, faltas);
```

Confira o [painel da turma](http://localhost:3333/api/dashboard/kpis?periodo=Manha) e a [lista de estudantes sem classificação de risco](http://localhost:3333/api/estudantes?risco=SEM_REGISTRO). Apenas o Estudante C deve aparecer nessa lista.

</details>

## Referência da API

| Método e rota | Finalidade | Parâmetros |
| --- | --- | --- |
| `GET /api/health` | Verificar a conexão com o banco | Nenhum |
| `GET /api/dashboard/kpis` | Calcular indicadores do grupo selecionado | `local`, `periodo`, `risco`, `forms` |
| `GET /api/estudantes` | Buscar por nome, código da turma ou sala | `search`, `local`, `periodo`, `risco`, `page`, `limit` |
| `GET /api/estudantes/:id` | Consultar um prontuário | ID do estudante no caminho |

O filtro `local` corresponde ao nome da unidade. Use `risco=SEM_REGISTRO` para encontrar estudantes sem classificação. O painel aceita `forms=SIM` ou `forms=NÃO`.

## Verificação e próximos passos

`npm test` verifica os tipos com o TypeScript e `npm run db:validate` valida o esquema Prisma. Ainda não há testes automatizados das rotas.

As prioridades são restringir o acesso aos prontuários, cobrir os filtros e indicadores com testes de integração e revisar o cálculo de `comDiagnostica`. Hoje esse campo conta estudantes com pelo menos uma avaliação de qualquer tipo.
