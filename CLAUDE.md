# Central Inteligente (home-dash) · instruções para a Claude

Painel de parede para um Galaxy Tab S10 FE (1280x800, horizontal): agenda, tarefas, clima, aniversários, controle da casa, música, estatísticas do PC e fotos, num servidor Node na VPS. Projeto da Rayanne (pt-BR, ela/dela), única usuária do sistema.

## Como trabalhar
- Responda sempre em **português (pt-BR)**, de forma simples, explicando cada passo: a mantenedora quer entender as decisões, não só recebê-las.
- Quando houver uma escolha a fazer, dê uma recomendação clara com o motivo.

## Leia antes de agir
1. [`docs/backlog.md`](docs/backlog.md): a quebra de tarefas. Para escrever issues, siga o [`docs/issue-guide.md`](docs/issue-guide.md).
2. [`docs/architecture.md`](docs/architecture.md) (vale sobre o PRD quando divergem) e os ADRs em [`docs/adr/`](docs/adr/).
3. [`docs/folder-structure.md`](docs/folder-structure.md): onde cada coisa fica.
4. [`docs/prd.md`](docs/prd.md): o que o produto faz e por quê.
5. Para trabalhar como orquestradora: [`docs/orchestration.md`](docs/orchestration.md).

O design está no projeto do Claude Design (`GTGn1jExsvaH711fcvCGaj`) e, a partir da tarefa E0-11, em [`docs/design/`](docs/design/README.md): **leitura obrigatória antes de qualquer trabalho de tela**. Em caso de divergência entre uma tela e o design system, perguntar à mantenedora.

## Estado atual (2026-12-22)
- PRD e arquitetura prontos (2026-12-14); design pronto (219 telas em 5 abas e estados).
- F0 pronta, menos a publicação na VPS: login, WebSocket, integrações, telas base e imagem Docker testada no CI.
- **Versão pequena primeiro** (decisão da mantenedora): o Início com clima, agenda e tarefas reais, uma semana de uso no tablet, depois refinar. **O código dela está pronto**, com Configurações (conexões, temas e modo noite); falta publicar na VPS e configurar o tablet ([`docs/runbook/primeira-publicacao.md`](docs/runbook/primeira-publicacao.md)). Pausados: E9 a E14 e o resto do E15. O andamento está no Project "Central Inteligente".
- A conta do Google é conectada em Configurações, Conexões (o endereço `/conexoes` leva até lá) ([`docs/runbook/google.md`](docs/runbook/google.md)).
- A VPS (Hostinger KVM 4) já roda o servidor de Project Zomboid (repositório `district-zero`); o painel convive com ele.
- Os documentos antigos do repositório `home-lab` (MQTT, RabbitMQ, Hub com filas) estão **substituídos** pela arquitetura deste repositório.

## Idiomas
- Interface e documentação (README, CONTRIBUTING, PRD, arquitetura, ADRs, backlog, issues) em **português**.
- Código, comentários no código, nomes de branch, mensagens de commit e **labels** do GitHub em **inglês**.
- **Sem emojis** em documentação, issues, PRs, commits e interface. Para destacar, use títulos, listas, checklists, tabelas, links e caixas `> [!NOTE]`.
- Commits em **Conventional Commits**: `tipo: descrição curta` (feat, fix, docs, chore, refactor, test, ci, build, style, perf).

## Git e GitHub ([ADR-0001](docs/adr/0001-branches-and-releases.md))
- Toda mudança, inclusive documentação, entra por **PR para a `develop`**, revisado no GitHub.
- A `main` só recebe o **PR de release** vindo da `develop`.
- Nunca fazer push direto na `main` ou na `develop`, nem pedir exceção nas proteções.
- Uma branch e um PR por tarefa; `Closes #n` no corpo do PR.
- Commit, push, PR e issue **só quando a mantenedora pedir** (ou quando a tarefa da issue pedir e a sessão tiver sido aberta para ela pela orquestradora).

## Segurança
- Nunca colocar no Git, em issues, PRs ou logs: segredos, senhas, tokens, chaves, IP ou hostname da VPS, chave de criptografia, dados reais de agenda, fotos ou respostas reais de API.
- Arquivos de teste são sintéticos.
- Nada que mude a VPS acontece sem um "sim" explícito (tarefas `layer:ops`, `[VPS]`).
- Uma sessão na nuvem não tem acesso SSH à VPS: tarefas na VPS são feitas numa sessão local.
- Tokens ficam só no servidor; o tablet nunca chama uma API externa.
