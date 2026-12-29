# Acesso individual à API local

Execute os comandos na raiz do projeto com Node.js 24. Cada modo e destino de banco possui contas, sessões e auditoria independentes. Escolha o modo e troque o endereço de exemplo pelo seu.

| Modo | Primeiro administrador | Início | Porta padrão |
| --- | --- | --- | --- |
| Consultas | `npm run acesso:admin -- --email=admin@example.org` | `npm start` | 3333 |
| Cadastros | `npm run acesso:admin -- --development --email=admin@example.org` | `npm run dev:cadastros` | 3334 |
| PIM restrito | `npm run acesso:admin -- --pim --email=admin@example.org` | `npm run pim:consultas` | 3335 |

A criação inicial só funciona em uma base de contas vazia. Execute em terminal privado, sem gravação de saída. Guarde a senha aleatória exibida uma única vez em um gerenciador de senhas. Se o terminal não for privado, adie a criação até ter um ambiente adequado.

## Sessão

No cliente HTTP local, selecione a porta do modo. Envie JSON com `Content-Type: application/json` para `POST /api/auth/login`.

```json
{"email":"admin@example.org","senha":"<senha gerada no terminal>"}
```

A resposta contém `token` e `expiraEm`. Envie `Authorization: Bearer <token>` em todas as demais requisições, incluindo `GET /api/health`. A sessão expira em oito horas e sobrevive à reinicialização. O processo aceita até 20 tentativas de login com formato válido por minuto, compartilhadas entre as contas. Excesso retorna 429. Não salve tokens em arquivos versionados.

- Confira a identidade em `GET /api/auth/me`.
- Troque a senha com `PATCH /api/auth/senha` e os campos `atual` e `nova`. Faça login novamente.
- Encerre a sessão atual com `POST /api/auth/logout`.

## Perfis

| Perfil | Indicadores | Lista e prontuários | Escrita pedagógica em cadastros | Contas e auditoria |
| --- | --- | --- | --- | --- |
| ADMIN | Todas as turmas | Todas | Completa | Sim |
| COORDENADOR | Todas as turmas | Todas | Completa | Não |
| INSTRUTOR | Sua turma | Sua turma | Apenas avaliações da turma | Não |
| MONITOR | Sua turma | Sem acesso | Nenhuma | Não |

Somente o modo de cadastros permite alterações pedagógicas. O servidor aplica o escopo antes de calcular indicadores, contar ou paginar. Prontuário fora da turma retorna 404. Uma operação sem permissão retorna 403 e uma sessão ausente ou inválida retorna 401.

## Administração

Use `POST /api/usuarios` com uma senha individual de pelo menos 15 caracteres e no máximo 72 bytes UTF-8. Instrutor e monitor exigem exatamente uma turma existente. Omita `turmaId` para os demais perfis.

```json
{"email":"instrutor@example.org","senha":"<substitua por uma senha exclusiva>","perfil":"INSTRUTOR","turmaId":1}
```

Obtenha o ID em `GET /api/turmas` no modo de cadastros ou em `turmaId` de um estudante do próprio ambiente. Confira a turma no destino antes de conceder acesso.

- `GET /api/usuarios` lista contas e estados, sem hashes.
- `PATCH /api/usuarios/2` aceita uma alteração por vez. Envie `{"ativo":false}` para desativar, `{"ativo":true}` para reativar, o campo `senha` para redefinir a senha ou o vínculo completo, por exemplo `{"perfil":"INSTRUTOR","turmaId":2}`. Cada alteração revoga as sessões da conta. O administrador não pode alterar o próprio perfil ou estado.
- `GET /api/auditoria` retorna os 200 eventos mais recentes em ordem decrescente. Os registros incluem horário UTC, identificador do usuário quando autenticado, método, rota, alvo numérico quando disponível e status HTTP. A API não grava o corpo nem os termos da pesquisa nessa trilha.

## Limites operacionais

A pasta privada `.acesso/` contém bases SQLite locais identificadas por modo e destino. Proteja a pasta com permissões do sistema operacional e inclua-a em backups protegidos. Não a compartilhe nem a envie ao Git. Operadores com acesso aos arquivos podem alterar as contas e os registros. A auditoria ocorre após a resposta HTTP, sem garantia transacional e sem limpeza automática. O módulo `node:sqlite` pode emitir aviso experimental no Node 24.

Os vínculos usam o ID da turma. Revise os acessos antes de restaurar dados ou reutilizar IDs. O controle vale para esta instância local da API. Scripts administrativos e conexões diretas ao banco usam suas próprias credenciais. Mantenha o serviço em loopback.
