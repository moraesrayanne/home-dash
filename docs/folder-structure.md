# Estrutura de pastas

**Status:** Proposta para a Fase 0. **Base:** [`architecture.md`](architecture.md).

Nomes de pastas e arquivos em inglês (código); os comentários aqui, em português.

```
home-dash/
├── apps/
│   ├── web/                  frontend: SPA React (Vite) para o tablet, servida pelo server em produção
│   ├── server/               backend: Fastify + SQLite + WebSocket + integrações + CLI
│   └── agent/                agente do PC (Node, Windows): coleta métricas e envia ao server
├── packages/
│   └── shared/               contratos Zod e tipos usados por web, server e agent
├── deploy/                   como rodar na VPS
│   ├── compose.yaml          server + caddy + volume (produção)
│   ├── compose.shared-proxy.yaml   complemento: atrás de outro proxy da mesma máquina
│   ├── panel.caddy           cabeçalhos de segurança e proxy, comuns aos dois modos
│   ├── Caddyfile · Caddyfile.shared-proxy   entrada direta (HTTPS) ou atrás do outro proxy
│   ├── backup-db.sh · restore-db.sh         cópia e restauração do banco
│   └── .env.example          variáveis, só com valores de exemplo
├── tools/                    regras de lint, hooks e o teste da pilha de produção (tools/deploy)
├── docs/                     PRD, arquitetura, ADRs, backlog, runbooks (pt-BR)
│   ├── adr/ · runbook/ · design/ · releases/
├── .github/                  workflows, modelos de issue e de PR, dependabot
├── .yarn/releases/           binário do Yarn 4 versionado
└── CLAUDE.md · README.md · CONTRIBUTING.md · SECURITY.md · LICENSE
```

## `packages/shared`

Contratos entre as três apps. Não importa nada das apps.

```
src/
├── ws/            envelope { type, payload, ts } e a união de mensagens (servidor ↔ tablet ↔ agente)
├── domain/        CalendarEvent, Task, Weather, Device, Scene, NowPlaying, PcMetrics, Photo
├── errors/        formato único de erro da API
├── weather/       pedido e resposta do clima de um lugar (`POST /api/weather`)
└── settings/      esquema de cada chave de configuração
```

## `apps/server`

```
src/
├── app/           raiz de composição, HTTP, encerramento gracioso
├── core/          regras puras, sem I/O (ex.: estado do aniversário, histerese do alerta)
├── modules/       um por assunto: auth, calendar, tasks, weather, birthdays, devices, music, pc, photos, settings
│   └── <módulo>/  routes.ts · service.ts · ports.ts (interface do provedor) · providers/ (Google, Tuya, Fake…)
├── platform/      config, logger, db (Drizzle ou equivalente, migrações), crypto, ws-hub, scheduler/cache
└── cli/           create-user, reset-password, create-agent-token, version
```

Regras: `core` não faz I/O; módulos se falam por portas, nunca pelos provedores; só a raiz de composição escolhe o provedor real ou o falso (`HD_ENV=sim` ou `real`; sem a variável, vale `sim` fora de produção e `real` com `NODE_ENV=production`).

## `apps/web`

```
src/
├── app/           roteador, layout (cabeçalho + barra de abas), providers
├── features/      inicio (cartões), agenda, casa, pc, fotos, login, conexoes
├── components/    componentes base do design system
├── lib/           cliente WebSocket, formatadores pt-BR, hooks
└── styles/        theme.css (tokens do design)
```

## `apps/agent`

```
src/
├── collectors/    cpu-memory (systeminformation e node:os), gpu (nvidia-smi), cpu-temp (a decidir no spike E14-02)
├── connection/    WebSocket de saída com token e reconexão
├── sampler.ts     uma leitura por segundo, no formato de `agent.metrics`
└── main.ts
```

## Fronteiras (o ESLint barra)

- `shared` não importa de nenhuma app.
- `web` nunca importa do `server`; `server` nunca importa do `web`; `agent` só importa o `shared`.
- No `server`, `core/` não importa `platform/` nem `modules/`.
