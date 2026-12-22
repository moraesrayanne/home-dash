# Guia para escrever as issues

Cada tarefa do [backlog](backlog.md) vira uma issue. A linha do backlog diz **o quê**; a issue precisa dizer também **como**, **o que pode dar errado** e **como provar que ficou pronto**, para que quem pegar a tarefa (pessoa ou sessão do Claude) não precise redescobrir o contexto.

## Como trabalhar

1. **Estudar antes de escrever:** os requisitos do PRD, a arquitetura, a estrutura de pastas, as telas do design (quando há interface) e as tarefas de que a nova depende e que dependem dela.
2. **Dúvida não vira suposição.** O que os documentos não respondem vai para "Decisões em aberto" na issue, com uma recomendação.
3. **Sem dados sensíveis.** Nenhuma issue traz IP, hostname, token, chave, dado pessoal real ou resposta real de API.
4. Issues em **português**; labels e nomes de branch em **inglês**; sem emojis.

## Labels

Toda issue leva uma `type:*` (o modelo já coloca) e, quando conhecida, uma ou mais `layer:*`.

| Label | Quando usar |
| --- | --- |
| `type:task` | Tarefa do backlog, um PR |
| `type:epic` | Épico: agrupa as tarefas como sub-issues e não recebe PR |
| `type:spike` | Investigação com tempo limitado, que termina numa decisão registrada |
| `type:bug` | Algo que não funciona como esperado |
| `layer:shared`, `layer:server`, `layer:web`, `layer:agent` | Camada do código |
| `layer:docs`, `layer:infra`, `layer:ops` | Documentação; repositório e CI; ação na VPS |
| `accessibility` | Barreira de acessibilidade |
| `needs:maintainer` | Depende da mantenedora (decisão, conta, ação manual) |

## Modelos

Os modelos de tarefa, épico, spike e bug estão em [`.github/ISSUE_TEMPLATE/`](../.github/ISSUE_TEMPLATE/). Uma tarefa tem: Contexto, Objetivo, Escopo (inclui e não inclui), Abordagem técnica, Regras e casos de borda, Segurança, Testes, Critérios de aceite, Depende de, Decisões em aberto e Referências. Um épico tem: Objetivo, Requisitos do PRD, Critérios de aceite, Ordem das tarefas e Fora do escopo.

As issues iniciais foram geradas a partir dos dados do backlog; os textos completos estão nas próprias issues.
