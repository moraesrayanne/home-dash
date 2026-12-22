# Backlog · quebra de tarefas

**Status:** Proposto em 2026-12-22 (issues criadas no GitHub, ver links). Cada tarefa vira uma issue escrita conforme o [guia das issues](issue-guide.md).
**Base:** [PRD](prd.md), [arquitetura](architecture.md), [estrutura de pastas](folder-structure.md) e o design (`docs/design/`).

---

> [!IMPORTANT]
> **Primeira versão pequena (decisão da mantenedora, 2026-12-22).** Antes de seguir o backlog inteiro, o painel vai para o tablet só com o Início: clima, "Seu dia" e "Para hoje" com dados reais. Depois de cerca de uma semana de uso, o resto é refinado com base no que ela notar.
>
> - **Entram:** E4 (VPS e tablet), E6, E7 e E8.
> - **Pausados, não cancelados:** E9 (aniversários), E10 (aba Agenda), E11 e E12 (casa), E13 (Spotify), E14 (PC) e o que falta do E15 (fotos e modo ocioso).
> - Antes de construir cada cartão, a mantenedora aprova uma prévia dele.

## 1. Como ler

- **Fase (marco)** → **Épico** → **Tarefa**. Cada tarefa vira uma issue no GitHub, em português; cada épico é uma issue com as tarefas como sub-issues.
- Ordem em cada funcionalidade: **contrato (`shared`) → servidor (`server`) → tela (`web`)**.
- **Camada:** `shared`, `server`, `web`, `agent`, `infra`, `docs`, `ops` (label `layer:<camada>`).
- **`[VPS]`** e camada **`ops`** = ação na VPS. Só acontece com o sim explícito da mantenedora, numa sessão local.
- **`needs:maintainer`** = depende de uma decisão, conta ou ação que só a mantenedora pode fazer.
- **Depende de:** o que precisa estar pronto antes.

### Como fica no GitHub

| Item | Proposta |
| --- | --- |
| Marcos | `F0 · Base`, `F1 · MVP`, `F2 · Casa`, `F3 · Mídia e PC`, `F4 · Fotos e ocioso` |
| Épicos | Uma issue por épico, com as tarefas como sub-issues |
| Labels (inglês) | `type:*`, `layer:*`, `accessibility`, `needs:maintainer` |
| Project | Backlog → Pronto para começar → Em andamento → Em revisão (PR) → Na develop → Lançado |
| Branch e PR | Uma branch por tarefa, PR para a `develop` |

---

## 2. Visão geral e ordem

```mermaid
flowchart LR
  E0["E0 Fundação do repo"] --> E1["E1 Servidor"]
  E0 --> E2["E2 Front"]
  E1 --> E3["E3 Autenticação"]
  E3 --> E4["E4 VPS e tablet"]
  E2 --> E5["E5 Início"]
  E1 --> E6["E6 Google e Agenda"]
  E3 --> E6
  E6 --> E7["E7 Tarefas"]
  E6 --> E9["E9 Aniversários"]
  E1 --> E8["E8 Clima"]
  E6 --> E10["E10 Tela Agenda"]
  E5 --> E11["E11 Casa"]
  E11 --> E12["E12 Ar-condicionado"]
  E1 --> E13["E13 Spotify"]
  E3 --> E14["E14 Agente do PC"]
  E4 --> E14
  E3 --> E15["E15 Fotos e ocioso"]
  E15 --> E16["E16 Qualidade e lançamento"]
```

**Caminho crítico do MVP:** E0 → E1/E2 → E3 → E4 → E6 → E5/E7/E8/E9 → E10 → E16.
E8 (clima) e E5 (casca do Início) podem andar em paralelo com E6 assim que E1 e E2 estiverem prontos. Spikes e passos da mantenedora (E6-01, E9-01, E11-02, E12-01, E13-01) devem começar cedo: eles destravam tarefas depois.

---

## 3. F0 · Base

### [E0](https://github.com/moraesrayanne/home-dash/issues/1) · Fundação do repositório

Deixar o repositório pronto para receber funcionalidades: monorepo, qualidade automática, CI, proteções de branch, Docker e o design copiado para dentro do repo.

| ID | Tarefa | Camada | Depende de |
| --- | --- | --- | --- |
| [E0-01](https://github.com/moraesrayanne/home-dash/issues/18) | Criar a `develop` e torná-la a branch padrão | infra | — |
| [E0-02](https://github.com/moraesrayanne/home-dash/issues/19) | Base do monorepo: Yarn 4, workspaces e TypeScript estrito | infra | E0-01 |
| [E0-03](https://github.com/moraesrayanne/home-dash/issues/20) | Esqueleto das quatro workspaces | web, server, agent, shared | E0-02 |
| [E0-04](https://github.com/moraesrayanne/home-dash/issues/21) | ESLint e Prettier com as fronteiras entre camadas | infra | E0-03 |
| [E0-05](https://github.com/moraesrayanne/home-dash/issues/22) | Vitest em cada workspace, com cobertura | infra | E0-03 |
| [E0-06](https://github.com/moraesrayanne/home-dash/issues/23) | Hooks locais: lefthook e commitlint | infra | E0-04, E0-05 |
| [E0-07](https://github.com/moraesrayanne/home-dash/issues/24) | CI no GitHub Actions | infra | E0-06 |
| [E0-08](https://github.com/moraesrayanne/home-dash/issues/25) | Rulesets da `main` e da `develop` | infra | E0-07 |
| [E0-09](https://github.com/moraesrayanne/home-dash/issues/26) | Dependabot | infra | E0-07 |
| [E0-10](https://github.com/moraesrayanne/home-dash/issues/27) | Docker: imagens e Compose | infra | E0-03 |
| [E0-11](https://github.com/moraesrayanne/home-dash/issues/28) | Copiar o design para dentro do repositório | docs | E0-01 |
| [E0-12](https://github.com/moraesrayanne/home-dash/issues/29) | Spike: biblioteca de acesso ao SQLite (spike) | server | E0-10 |

### [E1](https://github.com/moraesrayanne/home-dash/issues/2) · Plataforma do servidor

A base do `apps/server` que todos os módulos usam: configuração, logs, HTTP, banco, credenciais criptografadas, hub WebSocket, cache com polling e as interfaces dos provedores.

| ID | Tarefa | Camada | Depende de |
| --- | --- | --- | --- |
| [E1-01](https://github.com/moraesrayanne/home-dash/issues/30) | Configuração tipada por variáveis de ambiente | server | E0-03 |
| [E1-02](https://github.com/moraesrayanne/home-dash/issues/31) | Logger com ocultação de segredos | server | E1-01 |
| [E1-03](https://github.com/moraesrayanne/home-dash/issues/32) | Fastify: validação com Zod, erro padrão e raiz de composição | server, shared | E1-01 |
| [E1-04](https://github.com/moraesrayanne/home-dash/issues/33) | Banco: esquema inicial, migrações e WAL | server | E0-12, E1-03 |
| [E1-05](https://github.com/moraesrayanne/home-dash/issues/34) | Credenciais criptografadas | server | E1-04 |
| [E1-06](https://github.com/moraesrayanne/home-dash/issues/35) | Hub WebSocket: envelope, snapshot e ping | server, shared | E1-03 |
| [E1-07](https://github.com/moraesrayanne/home-dash/issues/36) | Cache de integrações, agendador de polling e resiliência | server | E1-04, E1-06 |
| [E1-08](https://github.com/moraesrayanne/home-dash/issues/37) | Interfaces dos provedores | shared, server | E1-03 |
| [E1-09](https://github.com/moraesrayanne/home-dash/issues/38) | Configurações do painel | server, shared | E1-04 |

### [E2](https://github.com/moraesrayanne/home-dash/issues/3) · Plataforma do front

A casca do `apps/web` para 1280x800 na horizontal: tokens do design system, barra de abas, cliente WebSocket, componentes base, avisos na tela e estados globais.

| ID | Tarefa | Camada | Depende de |
| --- | --- | --- | --- |
| [E2-01](https://github.com/moraesrayanne/home-dash/issues/39) | Base visual: Tailwind e tokens do design system | web | E0-03, E0-11 |
| [E2-02](https://github.com/moraesrayanne/home-dash/issues/40) | Layout 1280x800: cabeçalho e barra de abas | web | E2-01 |
| [E2-03](https://github.com/moraesrayanne/home-dash/issues/41) | Cliente WebSocket com reconexão e estado | web | E1-06, E2-02 |
| [E2-04](https://github.com/moraesrayanne/home-dash/issues/42) | Componentes base do design system | web | E2-01 |
| [E2-05](https://github.com/moraesrayanne/home-dash/issues/43) | Avisos na tela (notificações) | web, shared | E2-04, E1-06 |
| [E2-06](https://github.com/moraesrayanne/home-dash/issues/44) | Estados globais: sem conexão, reconectando e quiosque | web | E2-03, E2-04 |
| [E2-07](https://github.com/moraesrayanne/home-dash/issues/45) | Utilitários pt-BR: datas, fuso e números | web, shared | — |
| [E2-08](https://github.com/moraesrayanne/home-dash/issues/46) | Acessibilidade e movimento reduzido | web | E2-04 |

### [E3](https://github.com/moraesrayanne/home-dash/issues/4) · Autenticação e acesso

Proteger o painel, que mostra a agenda e controla a casa: login por senha com sessão longa para o tablet, CLI para criar a conta e redefinir a senha, e o token do agente do PC.

| ID | Tarefa | Camada | Depende de |
| --- | --- | --- | --- |
| [E3-01](https://github.com/moraesrayanne/home-dash/issues/47) | Senha com argon2id e CLI da conta | server | E1-04 |
| [E3-02](https://github.com/moraesrayanne/home-dash/issues/48) | Login, sessão longa e proteções | server, shared | E3-01, E1-03 |
| [E3-03](https://github.com/moraesrayanne/home-dash/issues/49) | WebSocket autenticado e token do agente | server, agent | E3-02, E1-06 |
| [E3-04](https://github.com/moraesrayanne/home-dash/issues/50) | Tela de login e proteção de rotas no web | web | E3-02, E2-02 |

### [E4](https://github.com/moraesrayanne/home-dash/issues/5) · Implantação na VPS e tablet

Colocar a base no ar: Compose na VPS ao lado do servidor de Zomboid, HTTPS, Tailscale, Fully Kiosk no tablet e backup do volume. Tarefas na VPS só acontecem com o sim explícito da mantenedora.

| ID | Tarefa | Camada | Depende de |
| --- | --- | --- | --- |
| [E4-01](https://github.com/moraesrayanne/home-dash/issues/51) | [VPS] Subir o Compose do painel ao lado do Zomboid | ops, infra | E0-10, E3-02 |
| [E4-02](https://github.com/moraesrayanne/home-dash/issues/52) | [VPS] Domínio, DNS e HTTPS com Caddy | ops, infra | E4-01 |
| [E4-03](https://github.com/moraesrayanne/home-dash/issues/53) | [VPS] Tailscale na VPS e no PC | ops | E4-01 |
| [E4-04](https://github.com/moraesrayanne/home-dash/issues/54) | Configurar o tablet com Fully Kiosk | docs, ops | E4-02 |
| [E4-05](https://github.com/moraesrayanne/home-dash/issues/55) | [VPS] Backup diário do volume e teste de restauração | ops, infra | E4-01 |
| [E4-06](https://github.com/moraesrayanne/home-dash/issues/56) | Runbooks de deploy, rollback e release | docs | E4-01 |

---

## 4. F1 · MVP

### [E5](https://github.com/moraesrayanne/home-dash/issues/6) · Início: hora, saudação e cartões

A tela Início como casca: hora, data, saudação e a grade de cartões (Seu dia, Clima, Casa, Spotify) com todos os estados de carregamento, vazio e erro do design.

| ID | Tarefa | Camada | Depende de |
| --- | --- | --- | --- |
| [E5-01](https://github.com/moraesrayanne/home-dash/issues/57) | Cabeçalho do Início: hora, dia da semana, data e saudação | web | E2-02, E2-07, E2-03 |
| [E5-02](https://github.com/moraesrayanne/home-dash/issues/58) | Grade do Início e estados dos cartões | web | E5-01, E2-04 |
| [E5-03](https://github.com/moraesrayanne/home-dash/issues/174) | Tela de Configurações com Conexões | web | E5-02, E6-02 |
| [E5-04](https://github.com/moraesrayanne/home-dash/issues/175) | Temas Floresta e Noite | web | E5-03 |

### [E6](https://github.com/moraesrayanne/home-dash/issues/7) · Google: login e Agenda

Conectar a conta Google (OAuth) e mostrar a agenda do dia no cartão Seu dia, com próximo compromisso e contagem regressiva.

| ID | Tarefa | Camada | Depende de |
| --- | --- | --- | --- |
| [E6-01](https://github.com/moraesrayanne/home-dash/issues/59) | Criar o projeto Google Cloud e publicar o app "Em produção" | ops, docs | — |
| [E6-02](https://github.com/moraesrayanne/home-dash/issues/60) | Módulo OAuth do Google: conectar e renovar | server, web | E1-05, E3-02, E6-01 |
| [E6-03](https://github.com/moraesrayanne/home-dash/issues/61) | GoogleCalendarProvider e módulo de agenda no servidor | server, shared | E6-02, E1-07, E1-08 |
| [E6-04](https://github.com/moraesrayanne/home-dash/issues/62) | Cartão Seu dia: agenda de hoje e amanhã, próximo compromisso | web | E6-03, E5-02 |

### [E7](https://github.com/moraesrayanne/home-dash/issues/8) · Tarefas do Google

Listar as tarefas pendentes e concluir uma com um toque, gravando no Google Tasks.

| ID | Tarefa | Camada | Depende de |
| --- | --- | --- | --- |
| [E7-01](https://github.com/moraesrayanne/home-dash/issues/63) | GoogleTasksProvider e módulo de tarefas no servidor | server, shared | E6-02, E1-07, E1-08 |
| [E7-02](https://github.com/moraesrayanne/home-dash/issues/64) | Concluir e criar tarefa: `task.toggle` e `task.add` | server, shared | E7-01, E1-06 |
| [E7-03](https://github.com/moraesrayanne/home-dash/issues/65) | Cartão Tarefas no Início | web | E7-02, E5-02 |

### [E8](https://github.com/moraesrayanne/home-dash/issues/9) · Clima

Temperatura atual, máxima e mínima, condição e previsão por hora, via Open-Meteo.

| ID | Tarefa | Camada | Depende de |
| --- | --- | --- | --- |
| [E8-01](https://github.com/moraesrayanne/home-dash/issues/66) | OpenMeteoProvider e módulo de clima no servidor | server, shared | E1-07, E1-08, E1-09 |
| [E8-02](https://github.com/moraesrayanne/home-dash/issues/67) | Cartão Clima no Início | web | E8-01, E5-02 |
| [E8-03](https://github.com/moraesrayanne/home-dash/issues/163) | Localização do aparelho para o clima | web | E8-01 |
| [E8-04](https://github.com/moraesrayanne/home-dash/issues/169) | Clima pela localização de cada aparelho | server, shared, web | E8-01, E8-02, E8-03 |
<<<<<<< HEAD
| [E8-05](https://github.com/moraesrayanne/home-dash/issues/173) | Nome da cidade no cartão Clima | server, shared, web | E8-04 |
=======
| [E8-05](https://github.com/moraesrayanne/home-dash/issues/173) | Nome da cidade no cartão Clima | server, shared, web | E8-02, E8-04 |
>>>>>>> 42e6531 (feat: show the city name on the weather card)

### [E9](https://github.com/moraesrayanne/home-dash/issues/10) · Aniversários

Nunca esquecer um aniversário: calendário dedicado, faixa discreta de 3 a 1 dia antes, destaque grande no dia e lembrete no celular pelo Google Calendar.

| ID | Tarefa | Camada | Depende de |
| --- | --- | --- | --- |
| [E9-01](https://github.com/moraesrayanne/home-dash/issues/68) | Spike: aniversários criados pela API notificam no celular? (spike) | server | E6-02 |
| [E9-02](https://github.com/moraesrayanne/home-dash/issues/69) | Serviço de aniversários no servidor | server, shared | E9-01, E6-03 |
| [E9-03](https://github.com/moraesrayanne/home-dash/issues/70) | Faixa e destaque de aniversário no Início | web | E9-02, E6-04 |

### [E10](https://github.com/moraesrayanne/home-dash/issues/11) · Tela Agenda

A tela dedicada: linha do dia, calendário do mês e tarefas, com os estados do design.

| ID | Tarefa | Camada | Depende de |
| --- | --- | --- | --- |
| [E10-01](https://github.com/moraesrayanne/home-dash/issues/71) | Aba Agenda: linha do dia e navegação por dia e semana | web | E6-03, E2-02 |
| [E10-02](https://github.com/moraesrayanne/home-dash/issues/72) | Aba Agenda: calendário do mês | web | E10-01 |
| [E10-03](https://github.com/moraesrayanne/home-dash/issues/73) | Aba Agenda: tarefas | web | E7-02, E10-01 |

---

## 5. F2 · Casa

### [E11](https://github.com/moraesrayanne/home-dash/issues/12) · Casa: dispositivos e cenas

Controlar luzes, fitas e tomadas Tuya pela nuvem e acionar cenas, com o estado real de cada dispositivo.

| ID | Tarefa | Camada | Depende de |
| --- | --- | --- | --- |
| [E11-01](https://github.com/moraesrayanne/home-dash/issues/74) | Contrato de dispositivos, cenas e comandos | shared, server | E1-06, E1-08 |
| [E11-02](https://github.com/moraesrayanne/home-dash/issues/75) | Spike: Tuya Cloud (limites, projeto e mensagens) (spike) | server | — |
| [E11-03](https://github.com/moraesrayanne/home-dash/issues/76) | TuyaCloudProvider: listar, estado e comandos | server | E11-01, E11-02, E1-05 |
| [E11-04](https://github.com/moraesrayanne/home-dash/issues/77) | Estado em tempo real e dispositivos offline | server | E11-03, E1-07 |
| [E11-05](https://github.com/moraesrayanne/home-dash/issues/78) | Cenas: executar vários dispositivos em até 3 s | server | E11-03 |
| [E11-06](https://github.com/moraesrayanne/home-dash/issues/79) | Aba Casa: dispositivos | web | E11-04, E2-02 |
| [E11-07](https://github.com/moraesrayanne/home-dash/issues/80) | Aba Casa: cenas | web | E11-05, E11-06 |
| [E11-08](https://github.com/moraesrayanne/home-dash/issues/81) | Cartão Casa no Início e indicadores de conexão | web | E11-04, E5-02 |

### [E12](https://github.com/moraesrayanne/home-dash/issues/13) · Ar-condicionado Hisense

Ligar, desligar e ajustar a temperatura do ar pela ConnectLife, em um driver isolado, com plano B por controle IR.

| ID | Tarefa | Camada | Depende de |
| --- | --- | --- | --- |
| [E12-01](https://github.com/moraesrayanne/home-dash/issues/82) | Spike: ConnectLife lê e escreve no Hisense? (quando o aparelho chegar) (spike) | server | — |
| [E12-02](https://github.com/moraesrayanne/home-dash/issues/83) | Driver do ar-condicionado (`DeviceProvider`) | server | E12-01, E11-01 |
| [E12-03](https://github.com/moraesrayanne/home-dash/issues/84) | Tela de detalhe do ar-condicionado | web | E12-02, E11-06 |

---

## 6. F3 · Mídia e PC

### [E13](https://github.com/moraesrayanne/home-dash/issues/14) · Spotify

Mostrar o que toca e controlar a reprodução.

| ID | Tarefa | Camada | Depende de |
| --- | --- | --- | --- |
| [E13-01](https://github.com/moraesrayanne/home-dash/issues/85) | Spike: endpoints do Spotify disponíveis em Development Mode (spike) | server | — |
| [E13-02](https://github.com/moraesrayanne/home-dash/issues/86) | SpotifyProvider: tocando agora | server, shared | E13-01, E1-05, E1-07 |
| [E13-03](https://github.com/moraesrayanne/home-dash/issues/87) | Controles do player: `player.command` | server | E13-02 |
| [E13-04](https://github.com/moraesrayanne/home-dash/issues/88) | Cartão Spotify no Início | web | E13-03, E5-02 |

### [E14](https://github.com/moraesrayanne/home-dash/issues/15) · Agente do PC e tela PC

Telemetria do notebook (CPU, GPU, memória, VRAM, temperaturas) a cada ~1 s, estado "PC desligado" e alerta de temperatura crítica.

| ID | Tarefa | Camada | Depende de |
| --- | --- | --- | --- |
| [E14-01](https://github.com/moraesrayanne/home-dash/issues/89) | Agente do PC: coleta de CPU, memória e GPU | agent, shared | E0-03 |
| [E14-02](https://github.com/moraesrayanne/home-dash/issues/90) | Spike e coleta: temperatura da CPU no Windows (spike) | agent | E14-01 |
| [E14-03](https://github.com/moraesrayanne/home-dash/issues/91) | Agente: conexão ao servidor, serviço do Windows | agent | E14-01, E3-03, E4-03 |
| [E14-04](https://github.com/moraesrayanne/home-dash/issues/92) | Servidor: endpoint do agente, retransmissão e presença | server, shared | E3-03, E1-06, E14-01 |
| [E14-05](https://github.com/moraesrayanne/home-dash/issues/93) | Tela PC: métricas e mini-gráficos | web | E14-04, E2-02 |
| [E14-06](https://github.com/moraesrayanne/home-dash/issues/94) | Tela PC: desligado, ligando e sem dados | web | E14-05 |
| [E14-07](https://github.com/moraesrayanne/home-dash/issues/95) | Alerta de temperatura crítica | server, web | E14-05, E1-09 |

---

## 7. F4 · Fotos e ocioso

### [E15](https://github.com/moraesrayanne/home-dash/issues/16) · Fotos e modo ocioso

Galeria e slideshow de fotos enviadas por uma página do próprio painel, e o modo ocioso com fotos e relógio.

| ID | Tarefa | Camada | Depende de |
| --- | --- | --- | --- |
| [E15-01](https://github.com/moraesrayanne/home-dash/issues/96) | Envio de fotos: página própria e processamento | server, web | E3-02, E1-04 |
| [E15-02](https://github.com/moraesrayanne/home-dash/issues/97) | Listar e servir fotos | server, shared | E15-01 |
| [E15-03](https://github.com/moraesrayanne/home-dash/issues/98) | Aba Fotos: galeria e tela cheia | web | E15-02, E2-02 |
| [E15-04](https://github.com/moraesrayanne/home-dash/issues/99) | Slideshow | web | E15-03 |
| [E15-05](https://github.com/moraesrayanne/home-dash/issues/100) | Modo ocioso: fotos e relógio | web, server | E15-04, E5-01, E1-09 |

### [E16](https://github.com/moraesrayanne/home-dash/issues/17) · Qualidade e lançamento

Fechar cada versão com qualidade medida: acessibilidade, desempenho no tablet, resiliência e checklist de release.

| ID | Tarefa | Camada | Depende de |
| --- | --- | --- | --- |
| [E16-01](https://github.com/moraesrayanne/home-dash/issues/101) | Auditoria de acessibilidade | web, docs | E5-02 |
| [E16-02](https://github.com/moraesrayanne/home-dash/issues/102) | Desempenho e resiliência no tablet real | web, ops | E4-04 |
| [E16-03](https://github.com/moraesrayanne/home-dash/issues/103) | Checklist e notas da release v1.0.0 | docs | E16-01, E16-02, E4-06 |

---

## 8. Fora do escopo

Controle por voz, acesso de outras pessoas, app de celular próprio, Raspberry Pi como ponte local, Immich, notícias, câmeras, lembretes de remédio, pomodoro, trocar o Google Tasks pelo Todoist, status do servidor de Project Zomboid.
