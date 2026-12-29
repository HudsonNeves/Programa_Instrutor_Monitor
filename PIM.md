# Consulta restrita de dezembro de 2026

O esquema `pim_202612` pertence à branch de desenvolvimento. O esquema `public` permanece destinado à demonstração. Os comandos abaixo usam a raiz do projeto.

## Consultar

Para executar a versão compilada, rode `npm run build` e depois `npm run start:build -- --pim`. O teste equivalente é `node tests/pim.cjs --build`.

1. Mantenha `.env.development` e `.env.pim` privados. Guarde uma cópia segura da chave em cofre autorizado. A perda de `PIM_KEY` impede recuperar os campos cifrados do banco. Não envie arquivos de ambiente, relatórios individuais ou a planilha ao Git.
2. Execute `npm run pim:conferir` para verificar os totais e a leitura dos campos cifrados, sem mostrar o conteúdo.
3. Crie o primeiro administrador uma vez com `npm run acesso:admin -- --pim --email=admin@example.org`, substituindo o e-mail. Execute `npm run pim:consultas` e [faça login](ACESSO.md) em `http://127.0.0.1:3335/api`. O antigo `PIM_TOKEN` é ignorado. Preserve `PIM_KEY` no arquivo privado e nunca a envie ao cliente.
4. Consulte as rotas autorizadas para o perfil. O filtro por nome é aplicado em memória local. A API não oferece escrita pedagógica neste modo. Encerre com Ctrl+C.

O teste opcional `node tests/pim.cjs` inicia e encerra a API na porta 3335 e exige essa porta livre. Após login de administrador ou coordenador, pare a API sem encerrar a sessão e forneça o token temporário pela variável de processo `PIM_SESSAO`. Remova a variável após o teste e faça logout ao reiniciar. Não exponha o serviço em rede. A restrição de escrita é da API. O proprietário do banco e os perfis administrativos do Neon têm privilégios elevados. Nomes, instrutores e relatos são cifrados na aplicação com AES-256-GCM. Os demais campos pedagógicos são consultáveis no banco por perfis privilegiados.

## Desempenho da busca por nome

A primeira busca percorre os nomes cifrados do grupo autorizado em lotes de até 500, ordenados por ID. Consultas simultâneas iguais compartilham essa leitura. Por 60 segundos, as próximas páginas e repetições podem reutilizar os IDs correspondentes ao termo, filtros e escopo de turma. A API continua consultando o banco para contagem, código da turma, sala e dados da página, aplicando as permissões a cada requisição.

O cache local de cada processo usa chaves derivadas do termo e dos filtros, sem guardar nomes em claro. Há no máximo 64 entradas e resultados com mais de 5.000 IDs são descartados após a leitura. Entradas vencidas são removidas na próxima busca. Se houver correção externa na fotografia, reinicie a API para invalidar os resultados imediatamente. Os modos com dados editáveis não usam esse cache.

Execute `npm run bench:busca` para comparar dez buscas iguais sobre 375 e 5.000 registros fictícios. A medição cobre a filtragem em memória, sem rede, SQL ou montagem da resposta HTTP.

## Origem e reconciliação

O arquivo PIM de dezembro tem uma aba. A linha 2 contém cabeçalhos. As linhas 3 a 377 foram preservadas individualmente. A linha 1 contém totais e AM378 tem uma marca sem identificação. A tabela `"OrigemPim"` conserva a linha, o código original, dias, instrutor, situação, evidência, atividade, data e horário quando disponíveis. Os IDs da carga correspondem às linhas, sem representar matrículas permanentes.

- B a I fornecem instrutor, turma, unidade, nome, faltas até 07/12, curso, dias e período. Valores ausentes continuam nulos. A média usa 213 valores, incluindo zeros.
- J a T, U a AF e AG a AN fornecem vínculos de competências, barreiras e oficinas. Somente marcações SIM após remover espaços são positivas. Preenchimento do questionário não comprova origem pelo Forms.
- AO a BF fornecem agendamentos e relatos. A data vem do cabeçalho e o horário original é guardado separadamente. BG a BK ajudam na conferência de participação e situação. Não há risco explícito.
- Revisar os pares de linhas 130/361, 142/365, 172/364, 231/363, 346/360 e 368/376. Conferir também o código abreviado na linha 75. As 375 linhas contêm 369 nomes normalizados distintos. Os indicadores contam linhas.
- Há 47 códigos e 61 combinações de código, unidade, curso e período. Os 14 códigos com divergência recebem sufixos técnicos ~1 e ~2. As diferenças precisam de confirmação pedagógica.

## Reproduzir a conferência

O extrator requer Python 3 com openpyxl. Se necessário, indique o executável em `PIM_PYTHON`. Rode `node scripts/importar.cjs simular "<caminho.xlsx>"` para testar em memória. O comando valida o layout e as contagens desta edição. A planilha original é aberta somente para leitura.

A opção `gravar` é exclusiva da primeira carga e falha se o esquema já existir. A transação verifica a branch, cria as tabelas, importa o conteúdo e confere os totais antes de confirmar. Não reaplique migrations de demonstração ao esquema restrito. Uma nova edição precisa de reconciliação de matrículas e de um plano de atualização próprio.
