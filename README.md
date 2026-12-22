# Central Inteligente (home-dash)

Painel de parede feito sob medida para um **Galaxy Tab S10 FE** (1280x800, na horizontal): agenda do Google, tarefas, clima, aniversários, controle da casa (Tuya e ar-condicionado), Spotify, estatísticas do PC com alerta de temperatura e fotos. Roda num servidor Node na VPS, em Docker, e conversa com o tablet por WebSocket.

> [!NOTE]
> **Situação:** planejamento concluído (PRD, arquitetura e design prontos). Backlog e issues criados; **ainda sem código**. A implementação começa pela fase F0, na ordem do [backlog](docs/backlog.md).

## Como é

| Parte | O que faz |
| --- | --- |
| `apps/web` | Telas do tablet: Início, Agenda, Casa, PC e Fotos |
| `apps/server` | Autentica, fala com as APIs externas, guarda cache e segredos, transmite mudanças |
| `apps/agent` | Lê CPU, GPU, memória e temperaturas do PC com Windows e envia pelo Tailscale |
| `packages/shared` | Contratos Zod e tipos usados pelas três |

Tecnologias: Yarn 4 workspaces, TypeScript, Vite + React, Fastify, SQLite, WebSocket, Docker Compose e Caddy.

## Documentação

| Documento | Para que serve |
| --- | --- |
| [PRD](docs/prd.md) | O que o produto faz e por quê |
| [Arquitetura](docs/architecture.md) | Decisões, componentes, mensagens, dados e segurança (vale sobre o PRD) |
| [Backlog](docs/backlog.md) | Fases, épicos e tarefas, com dependências |
| [Estrutura de pastas](docs/folder-structure.md) | Onde cada coisa fica |
| [Guia das issues](docs/issue-guide.md) | Como escrever issues |
| [Orquestração](docs/orchestration.md) | Como a sessão orquestradora abre sessões por issue |
| [Qualidade](docs/quality.md) | Regras de acessibilidade e como testar |
| [Design](docs/design/README.md) | Mapa das telas e do design system |
| [Contribuindo](CONTRIBUTING.md) | Fluxo de branches, commits e PRs |

## Fases

| Marco | Entrega |
| --- | --- |
| F0 · Base | Repositório, servidor, front, login, VPS e tablet em tela cheia |
| F1 · MVP | Agenda, tarefas, clima, aniversários, abas e avisos |
| F2 · Casa | Luzes, fitas, tomadas, cenas e ar-condicionado |
| F3 · Mídia e PC | Spotify, agente do PC e alerta de temperatura |
| F4 · Fotos e ocioso | Galeria, slideshow, envio de fotos e modo ocioso |

## Como rodar

Disponível depois da tarefa E0-03. Requisitos: Node na versão do [`.nvmrc`](.nvmrc) e Git; o Yarn 4 vem dentro do repositório.

```powershell
git clone https://github.com/moraesrayanne/home-dash.git
cd home-dash
yarn install
yarn dev
```

O desenvolvimento usa provedores falsos (`HD_ENV=sim`): nenhuma credencial é necessária. Em produção o servidor exige `HD_ENCRYPTION_KEY` e não sobe sem ela; todas as variáveis estão em `deploy/.env.example`. Para mudar algo só no seu computador, copie `apps/server/.env.example` para `apps/server/.env` (ignorado pelo Git): o `yarn dev` o lê.

## Segurança

Nada de segredos, tokens, IP ou hostname da VPS, nem dados reais de agenda ou fotos no Git. Veja a [política de segurança](SECURITY.md).

## Licença

[MIT](LICENSE)
