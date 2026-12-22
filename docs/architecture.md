# Arquitetura · Central Inteligente (Home Lab)

> Cópia do documento original (Claude Docs `JjETfPtQjHiKjsRarcKudX`, 2026-12-14), com a seção "Diferenças entre os documentos" acrescentada. Quando o PRD e este documento divergirem, vale este.

Tablet, PC e VPS conversam por um único servidor Node na VPS, que guarda todos os segredos, mantém cache das integrações e empurra mudanças por WebSocket. A Tuya é controlada pela nuvem no MVP; o controle local com Raspberry Pi fica para uma fase posterior.

## Decisões

| Tema | Decisão | Motivo |
| --- | --- | --- |
| Repositório | Monorepo com `web/`, `server/`, `agent/` e `shared/` (tipos TypeScript) | Os três compartilham o formato das mensagens |
| Backend | Node + TypeScript + Fastify | Leve, tipado, com bom suporte a WebSocket |
| Frontend | Vite + React + TypeScript, servido como arquivos estáticos | Já definido pela usuária |
| Tempo real | Um WebSocket por cliente (tablet e agente do PC); o servidor envia só mudanças | O tablet não faz polling |
| Banco | SQLite, acessado com Drizzle ORM + `better-sqlite3` em modo WAL ([ADR-0002](adr/0002-sqlite-access-library.md)) | Uma usuária, uma VPS, nada a administrar; binários prontos, sem toolchain na imagem |
| Segredos | Tokens do Google, Spotify, Tuya e ConnectLife só no servidor | Se o tablet for perdido, nada vaza |
| Integrações | Um módulo por integração, atrás de interfaces (`TaskProvider`, `CalendarProvider`, `DeviceProvider`, `MusicProvider`) | Trocar o Google Tasks é mexer em um módulo |
| Cache | O servidor guarda a última resposta de cada integração e a entrega na hora | A tela abre instantânea e sobrevive a uma API fora do ar |
| IoT no MVP | Tuya pela nuvem, chamada pelo servidor | Decidido em 14/12/2026; controle local com Raspberry Pi fica para uma fase posterior, atrás do mesmo `DeviceProvider` |
| Acesso | Tablet pelo domínio com login por senha; PC e VPS por Tailscale | A VPS é pública, então precisa de autenticação |
| Deploy | Docker Compose na VPS, com Caddy fazendo o HTTPS | Isola o projeto do servidor de Project Zomboid que já roda lá |
| Tablet | Fully Kiosk abrindo a URL; sem conexão, mostra aviso e os dados em cache | Sem app nativo |

## Componentes

| Componente | Onde roda | Responsabilidade |
| --- | --- | --- |
| `web` | Tablet (Fully Kiosk) | Desenha as telas, abre o WebSocket, envia comandos (luz, música, tarefa). Não guarda segredo nem regra de negócio |
| `server` | VPS (Docker) | Autentica, fala com as APIs externas, mantém cache e estado, transmite mudanças, serve o frontend e as fotos |
| `agent` | PC com Windows | Lê CPU, GPU, RAM e temperaturas a cada ~1 s e envia ao servidor pelo Tailscale; o PC inicia a conexão |
| `shared` | Biblioteca do monorepo | Tipos das mensagens, das entidades e validação (por exemplo Zod), usados pelos três |

Regras de fluxo: o tablet nunca chama uma API externa direto; o agente só envia dados e não recebe comandos; o servidor transmite métricas do PC ao tablet apenas enquanto a tela PC está aberta.

## Integrações

Os intervalos são propostas iniciais, ajustáveis por configuração.

| Integração | Autenticação | Atualização | Cache |
| --- | --- | --- | --- |
| Google Calendar (agenda e aniversários) | OAuth, app publicado "Em produção" | Consulta a cada 5 min e ao abrir a tela Agenda | Eventos de 14 dias atrás até 7 dias à frente |
| Google Tasks | OAuth (mesmo login) | A cada 2 min; ao concluir, reabrir ou criar uma tarefa, grava na hora | Pendentes e concluídas hoje, de uma lista |
| Open-Meteo (clima) | Sem chave | Quando um aparelho pede, no máximo a cada 15 min por lugar | Clima atual, máxima, mínima, sol e 12 h a partir da hora atual |
| Nominatim/OpenStreetMap (nome da cidade) | Sem chave | Uma vez por lugar novo, com 10 s ou mais entre duas consultas | Nome do município |
| Spotify | OAuth, modo Development | Consulta a cada ~3 s enquanto o Spotify toca e o Início está visível | Última música |
| Tuya (lâmpadas, tomadas) | Chaves do projeto Tuya Cloud | Consulta a cada ~10 s com a tela Casa aberta; comando enviado na hora | Estado de cada dispositivo |
| Ar-condicionado (ConnectLife) | Conta ConnectLife | Igual à Tuya, após o teste do aparelho | Estado do aparelho |
| Agente do PC | Token no cabeçalho, só pelo Tailscale | Envio de ~1 s | Última leitura; PC offline após ~5 s sem mensagens |
| Fotos | Pasta no servidor | Lista lida ao abrir a tela Fotos | Foto em até 1920 px e miniatura em até 480 px |

Agenda (Google Calendar, E6-03, `apps/server/src/modules/calendar`):

- **Quais calendários:** os marcados como visíveis no Google Agenda (`selected`, e não ocultos), com permissão de leitura dos detalhes. Para tirar ou pôr um calendário no painel, basta marcar ou desmarcar no Google.
- **Quais eventos:** de 14 dias atrás até 7 dias à frente, em dias inteiros de São Paulo, com as repetições já abertas pela API. Ficam de fora os cancelados, os que a usuária recusou, o "local de trabalho" e os aniversários (que são do E9).
- **O que vai para o web:** `{ events, partial }`. Cada evento tem `id` (um resumo sem significado), `title`, `start`, `end`, `allDay`, `location` (opcional: o lugar ou o nome do serviço, como "Google Meet") e `calendar` (`name`, `color`). Descrição, participantes e links nem são pedidos ao Google; links e e-mails escritos no título, no local ou no nome do calendário são retirados. O id de um calendário é um e-mail e nunca sai do servidor.
- **Dia inteiro:** `start` e `end` são datas (`AAAA-MM-DD`, fim exclusivo). `eventBounds`, em `shared`, dá o início e o fim em milissegundos para os dois tipos.
- **Tamanho:** o tablet recusa mensagens acima de 64 KB, então a agenda ocupa no máximo 60% disso. Se não couber, saem primeiro os eventos passados mais antigos.
- **Falhas:** um calendário que falha fica de fora e a resposta vai com `partial: true`. Sem conta: `error` com `not_configured`. Acesso encerrado: último valor com `needs_reauth`. Rede ou cota: último valor, `stale`. Um 401 renova o token uma vez; fora isso, nada é repetido antes da próxima consulta.
- **Troca de conta:** conectar e desconectar apagam na hora a agenda da memória e do cache, e uma consulta em andamento é descartada (`IntegrationRunner.restart`).
- **Cache:** a tabela `cache` guarda só o que vai para o web, sem criptografia. Cada consulta substitui a anterior; desconectar apaga. Com o acesso encerrado ou sem rede, o último valor fica até reconectar ou desconectar. No modo simulado nada é guardado.

Tarefas (Google Tasks, E7-01 e E7-02, `apps/server/src/modules/tasks`):

- **Qual lista:** uma só, a de `tasks.listId` nas configurações (`PUT /api/settings`). Sem escolha, ou se a escolhida sumir, vale a primeira da conta. Trocar a lista apaga a anterior da tela e consulta de novo na hora.
- **Quais tarefas:** as pendentes, na ordem da usuária no Google (cada subtarefa logo depois da sua tarefa; se a principal não está pendente, no fim), e depois as concluídas hoje em São Paulo, da mais recente para a mais antiga. Ficam de fora as apagadas e as sem título. Tarefas atribuídas no Docs ou no Chat entram, porque o Google as mostra na mesma lista.
- **Concluída, oculta e limpa:** o Google marca como `hidden` as tarefas concluídas nos aplicativos dele e também as que saíram com "limpar concluídas". A API não diz qual foi o caso, então uma concluída hoje aparece até a meia-noite mesmo depois de limpa.
- **O que vai para o web:** `id`, `title` (uma linha, até 500 caracteres), `done` e `due` (só o dia, opcional; o cartão do Início não o mostra). Notas e links nem são pedidos ao Google.
- **Tamanho:** até 30% de uma mensagem de 64 KB, com um quarto disso reservado para as concluídas. O que não cabe sai do fim de cada grupo.
- **Concluir e reabrir (`task.toggle`):** a lista muda para todos os aparelhos na hora e a gravação segue. O comando leva o estado desejado, não uma inversão: repetir não grava de novo, e vários toques seguidos na mesma tarefa terminam no último, com uma gravação por vez.
- **Criar (`task.add`):** a tarefa só aparece quando o Google confirma, já com o `id` verdadeiro e no topo da lista.
- **Sem duplicar:** a API do Google não aceita um identificador de quem pede. Por isso o `commandId`, criado pelo aparelho a cada intenção, é lembrado por 10 minutos, em memória: repetir o comando não cria outra tarefa. Sem `commandId`, o mesmo título durante a gravação ou até 3 s depois conta como toque duplo.
- **Leitura contra escrita:** uma consulta que começou antes de uma gravação terminar pode trazer o estado antigo. O que foi gravado vale por cima dela, até uma consulta mais nova.
- **Falhas:** a lista volta ao que se sabe que está no Google e quem pediu recebe um `notice`. Nada fica guardado para depois. Só um 401 é repetido, uma vez, com o token renovado, porque o Google recusou antes de gravar. Se o resultado é desconhecido (tempo esgotado, conexão caída no meio, erro 5xx ou resposta sem sentido), nada é repetido: o aviso diz isso e uma nova consulta mostra o que ficou no Google. Uma gravação tem 8 s, porque o cartão desiste em 10.
- **Conta:** os estados e a troca de conta são os mesmos da agenda. Uma gravação em andamento é cancelada quando a conta ou a lista muda.

Clima (Open-Meteo):

- **Um clima por aparelho (E8-04):** cada aparelho pede o clima de onde ele está, em `POST /api/weather`, com a sessão. A posição vai no corpo, nunca no endereço, que fica em logs. Por isso o clima não passa pelo WebSocket nem pelo `IntegrationRunner`, que publicam o mesmo valor para todos. A resposta tem o formato de estado das integrações (`status`, `data`, `fetchedAt`, `cause`) mais `simulated` e `refreshInMs`, que diz quando vale a pena perguntar de novo.
- **No servidor:** um valor por lugar (posição arredondada), guardado pelo intervalo de `intervals.weatherSeconds`. Pedidos simultâneos do mesmo lugar dividem uma consulta. São no máximo 20 lugares (sai o usado há mais tempo) e 300 consultas por hora (`rate_limited`). Com a API fora do ar, volta o último valor daquele lugar, como `stale`, e a próxima tentativa espera 1 min, dobrando até 5. Tudo só em memória: reiniciar o servidor custa uma consulta por lugar, e nenhuma posição vai para o banco.
- **No aparelho:** com o Início aberto, o web pergunta primeiro sem posição. Um servidor simulado já responde com o clima falso, e a localização nem é pedida. Um servidor real responde `not_configured`, e aí o navegador pede a permissão, uma vez. Depois ele repete no intervalo e ao voltar a internet ou a visibilidade. Se a permissão foi negada, só o botão do cartão pergunta de novo. A localização do navegador exige HTTPS (ou `localhost`).
- **O que fica no aparelho:** a última posição, arredondada, ou a recusa, no `localStorage` (`hd.device-location`). Antes a regra era nunca guardar a posição; ela mudou para que uma falha momentânea do GPS não deixe o cartão vazio. Negar a permissão apaga a posição.
- **Mudança de lugar:** a 5 km ou mais, o clima anterior sai da tela antes de o novo ser pedido. Abaixo disso é o mesmo lugar, para a oscilação do GPS não fazer o cartão recarregar.
- **Nome da cidade (E8-05):** o servidor pergunta ao Nominatim, do OpenStreetMap, o município da posição arredondada (`zoom=10`, em pt-BR) e o devolve em `placeName`, campo opcional da mesma resposta.
  - **Não atrasa o clima:** a consulta corre em segundo plano, com limite de 10 s, e a resposta nunca espera por ela. Enquanto o nome não chega, `refreshInMs` diminui, e o aparelho pergunta de novo em 30 s. Se a fonte falha, o clima segue sem nome, e a próxima tentativa, para qualquer lugar, espera de 1 min a 5 min.
  - **Lugar conhecido não é consultado de novo**, mesmo sem nome (no mar, por exemplo). São no máximo 200 nomes, só em memória: reiniciar o servidor custa uma consulta por lugar, e o aparelho mantém na tela o nome que já tinha.
  - **De onde sai o nome:** no Brasil, do campo `municipality`; em outros países, de `city`, `town` ou `village`. No Distrito Federal, que não tem municípios, a fonte devolve a região administrativa, e o servidor responde "Brasília". Em Fernando de Noronha, que é um distrito estadual, fica sem nome.
  - **[Política de uso](https://operations.osmfoundation.org/policies/nominatim/):** no máximo 1 consulta por segundo, `User-Agent` próprio (`wall-panel/1.0`, sem nada que identifique a usuária), cache e crédito visível. Consultas automáticas só são aceitas com poucos usuários e cache, que é o caso daqui. Ela também exige poder trocar de serviço sem atualizar o programa: `HD_NOMINATIM_URL` aceita outro endereço com a mesma API, ou `off` para ficar sem nome.
- **Privacidade:** as coordenadas são arredondadas para duas casas (cerca de 1 km) no aparelho e de novo no servidor. As requisições à Open-Meteo e ao Nominatim levam só elas, e nem elas nem o nome da cidade vão para o log.
- **Condição e variação:** o servidor publica a condição do céu. Calor, noite e noite com chuva são derivados da temperatura e do sol por `weatherLook`, em `shared`.
- **Termos:** uso gratuito não comercial, com um link de crédito para o Open-Meteo onde os dados aparecem. Quando há nome de cidade, também um link para a [página de direitos do OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL). No modo simulado os dados são inventados, e o cartão diz "Dados simulados" no lugar do crédito.

## Mensagens do WebSocket

Todas as mensagens são JSON no formato `{ type, payload, ts }`, com tipos definidos em `shared/`.

| Direção | `type` | Conteúdo |
| --- | --- | --- |
| Servidor → tablet | `snapshot` | Estado completo de todos os módulos, enviado ao conectar |
| Servidor → tablet | `calendar.updated` | Estado da integração (`status`, `fetchedAt`, `cause`) com `{ events, partial }` em `data` (também vai no `snapshot`, chave `calendar`) |
| Servidor → tablet | `tasks.updated` | Estado da integração (`status`, `fetchedAt`, `cause`) com a lista completa de tarefas em `data`: pendentes e concluídas hoje (também vai no `snapshot`, chave `tasks`) |
| Servidor → tablet | `device.updated` | Estado da integração (`status`, `fetchedAt`, `cause`) com a lista completa de dispositivos em `data`; o tablet guarda só a última mensagem de cada tipo |
| Servidor → tablet | `player.updated` | Música, progresso e estado do Spotify |
| Servidor → tablet | `pc.metrics`, `pc.status` | Leitura do PC (só com a tela PC aberta) e online/offline |
| Servidor → tablet | `settings.updated` | Configurações do painel alteradas (também vão no `snapshot`, chave `settings`) |
| Servidor → tablet | `connections.updated` | Estado das contas conectadas, sem dado da conta: `{ google: { status } }` (também vai no `snapshot`, chave `connections`) |
| Servidor → tablet | `notice` | Aviso por cima da tela: `level` (`info`, `success`, `warn`, `error`), `text` (até 140 caracteres) e `durationMs` opcional (2 a 30 s) |
| Tablet → servidor | `view.changed` | Tela atual; define o que o servidor precisa atualizar e transmitir |
| Tablet → servidor | `device.command` | `{ deviceId, command, value }`: ligar/desligar, brilho, cor ou temperatura de um dispositivo. A mensagem que aciona uma cena entra com a execução (E11-05) |
| Tablet → servidor | `task.toggle` | `{ id, done }`: concluir ou reabrir uma tarefa. A resposta é a lista nova, para todos; se falhar, também um `notice` para quem pediu |
| Tablet → servidor | `task.add` | `{ title, commandId? }`: criar uma tarefa. Um `commandId` (8 a 64 caracteres) por intenção impede a criação em dobro |
| Tablet → servidor | `player.command` | Play, pausa, próxima, anterior |
| Agente → servidor | `agent.metrics` | CPU, GPU, RAM, temperaturas, a cada ~1 s |
| Ambos | `ping` / `pong` | Detecta conexão caída; o cliente reconecta sozinho com espera crescente |

## Modelo de dados

| Tabela | Campos principais | Uso |
| --- | --- | --- |
| `credentials` | `provider`, `access_token`, `refresh_token`, `expires_at` (tokens criptografados) | Tokens de Google, Spotify, Tuya e ConnectLife. Do Google só fica o refresh token; linha sem ele quer dizer "precisa reconectar" |
| `cache` | `key`, `payload` (JSON), `fetched_at` | Última resposta de cada integração |
| `devices` | `id`, `provider`, `name`, `room`, `type`, `capabilities` (JSON: lista) | Catálogo de dispositivos e o que cada um aceita |
| `scenes` | `id`, `name`, `actions` (JSON: lista de dispositivo + comando) | Trabalhar, Jogar, Relaxar, Desligar tudo; criadas uma vez, por migração, sem ações |
| `settings` | `key`, `value` | Limites de alerta do PC (CPU 90 °C, GPU 83 °C), intervalos, lista de tarefas, tema |
| `photos` | `id`, `filename`, `added_at`, `width`, `height`, `content_hash` (único) | Fotos enviadas pela página de upload |
| `metrics_history` | `ts`, `cpu`, `gpu`, `ram`, `cpu_temp`, `gpu_temp` | Gráficos da tela PC; mantém só as últimas horas |
| `sessions` | `id`, `device_label`, `created_at`, `last_seen` | Logins ativos (tablet, celular) |

Tarefas e eventos não têm tabela própria: o Google é a fonte e o servidor só mantém cache, o que facilita trocar o provedor de tarefas.

## Segurança e deploy

- Tokens criptografados no SQLite; a chave de criptografia fica em variável de ambiente, fora do repositório.
- Login por senha longa (usuária única), com sessão longa (o tablet fica logado). O tablet não precisa do Tailscale.
- Sessão (E3-02): cookie `hd_session` (`HttpOnly`, `SameSite=Strict`, `Secure` em HTTPS) com um token aleatório; o banco guarda só o hash SHA-256 na tabela `sessions`. Vale `HD_SESSION_DAYS` dias (padrão 30) sem uso e renova a cada uso (a gravação de `last_seen` é no máximo a cada 5 min); teto absoluto de 180 dias. Só o relógio do servidor conta: o do tablet não influencia.
- Proteções: erro igual para senha errada e conta inexistente (com o mesmo custo de hash); bloqueio progressivo por IP (30 s, 1 min, 2 min... até 15 min após 5 erros) e limite global (30 tentativas por 10 min), em memória; CSRF por cabeçalho `X-HD-CSRF` em toda rota `/api` que muda estado, mais checagem de `Origin`; cabeçalhos básicos (`nosniff`, `X-Frame-Options`, `Referrer-Policy`...). HSTS, CSP e `Permissions-Policy` ficam no Caddy (`deploy/panel.caddy`): a política libera a localização só para o próprio painel e o envio de formulário só para ele e `accounts.google.com`. `POST /api/auth/logout-all` encerra todas as sessões (cookie roubado).
- Sessão no web (E3-04): sem sessão, só a tela de login existe; as abas e o WebSocket são montados depois do login. O login abre o Início, qualquer que fosse a aba; as exceções são `/fotos/enviar` e a seção Conexões das Configurações (`/configuracoes/conexoes`, ou o endereço antigo `/conexoes`), que continuam abertas. Sair fica em Configurações, Sobre (`POST /api/auth/logout`). O destino é sempre um caminho fixo no código, nunca um valor da URL. Só um 401 numa chamada `/api` (menos no próprio login) leva de volta ao login; servidor fora do ar nunca expulsa quem já entrou. Como o navegador não informa o motivo de uma recusa do WebSocket, cada falha de conexão é conferida em `GET /api/auth/me`, que também é chamado a cada 12 h para renovar o cookie. Toda chamada passa por `apps/web/src/api`, que envia o cabeçalho CSRF.
- Queda de conexão no web (E2-06, `apps/web/src/connection`): os últimos dados ficam na tela. Até 3 s nada aparece; depois o cabeçalho diz "Reconectando ao servidor" e, com 15 s, "Sem conexão, mostrando os últimos dados". Uma queda de 10 min ou mais termina com a página recarregada, para pegar uma versão nova ou destravar o cliente, mas só depois que `GET /api/auth/me` responde: com o servidor fora do ar, recarregar trocaria os dados por uma página de erro. Se o HTTP responde e só o `/ws` falha, a recarga acontece uma única vez até a conexão voltar.
- Rotas protegidas usam `{ preHandler: auth.requireSession }` (`modules/auth`).
- WebSocket (E3-03): `/ws` (tablet e web) exige o cookie de sessão e, se o navegador enviar `Origin`, ela precisa ser o próprio site; `/ws/agent` (PC) exige `Authorization: Bearer <token>` e que o IP de origem esteja nas redes permitidas (`HD_AGENT_NETWORKS`; padrão: as faixas do Tailscale, `100.64.0.0/10` e `fd7a:115c:a1e0::/48`). A recusa acontece antes do upgrade, com HTTP 401 (sem credencial) ou 403 (origem ou rede). O tipo de cliente é fixado pelo endpoint (o `?kind=` provisório foi removido). O token do agente tem 256 bits aleatórios, o banco guarda só o hash SHA-256 (tabela `agent_tokens`, uma linha) e a comparação é em tempo constante. Gerar ou trocar: `node apps/server/dist/cli/main.js create-agent-token` (o token novo aparece uma vez; o antigo deixa de valer). Ver [`docs/runbook/agent-token.md`](runbook/agent-token.md).
- Envio de fotos (E15-01): a página `/fotos/enviar` (para o celular, sem cabeçalho nem abas, atrás do mesmo login) manda **uma foto por requisição** para `POST /api/photos`, em multipart.
  - **O que entra:** JPEG, PNG e WebP, reconhecidos pelos primeiros bytes; o nome e o tipo declarados são ignorados. Limites: 25 MB por foto; 52 megapixels para JPEG comum e 24 para os formatos que precisam ser abertos inteiros (JPEG progressivo, PNG, WebP); 2 envios ao mesmo tempo e 120 a cada 10 min. A página aceita 30 fotos por escolha.
  - **O que fica:** `HD_DATA_DIR/photos/<id>.jpg` (até 1920 px) e `photos/thumbs/<id>.jpg` (até 480 px), sempre JPEGs novos, já na orientação certa e sem EXIF, GPS, XMP nem ICC. O original não é guardado. Uma foto é processada por vez.
  - **Repetida:** o SHA-256 do arquivo enviado fica em `content_hash`; o mesmo arquivo devolve a foto que já existe.
  - **Gravação:** os arquivos são escritos em `photos/.incoming/<id>/`, movidos e só então a linha é inserida. Um erro desfaz tudo; uma queda no meio é desfeita na próxima subida. Arquivos sem linha que não vieram de um envio interrompido nunca são apagados (podem ser de um backup).
  - **HEIC do iPhone:** o `sharp` pré-compilado não abre HEIC (HEVC). A conversão para JPEG acontece no próprio celular: a página não oferece HEIC no seletor, e então o iPhone entrega um JPEG; se um HEIC chegar mesmo assim, o Safari o converte na página. Um navegador que não abre HEIC recebe uma recusa explicada. Alternativas descartadas: decodificador em WebAssembly no servidor (uma dependência a mais e a imagem inteira na memória do container) e `libvips` compilado com HEVC (exige compilador na imagem).
- Conta do Google (E6-02, `apps/server/src/modules/google`): fluxo OAuth para servidor web, com `state` e PKCE.
  - **Rotas:** `GET /api/connect/google/start` leva ao Google, `GET /api/connect/google/callback` recebe o retorno e `POST /api/connect/google/disconnect` desconecta. As duas primeiras são abertas como página e sempre terminam num redirecionamento; um erro vira um código fixo em `/conexoes?google=<código>`, nunca algo copiado do retorno. No web, `/conexoes` leva à seção Conexões das Configurações com o mesmo código.
  - **Endereço de retorno:** `HD_PUBLIC_URL` mais `/api/connect/google/callback`, nunca o cabeçalho da requisição. Fora de produção o padrão é `http://localhost:5173`; no Compose ele sai de `HD_DOMAIN`.
  - **`state`:** 256 bits, uso único, 10 minutos, só em memória. O cookie de sessão é `SameSite=Strict` e não acompanha a volta do Google, então o início cria um cookie próprio (`hd_google_flow`, `HttpOnly`, `SameSite=Lax`, 10 minutos), que prova que é o mesmo navegador; o servidor confere também se o login que começou ainda vale.
  - **Escopos:** `calendar.events.readonly`, `calendar.calendarlist.readonly` e `tasks`. É tudo ou nada: se faltar um, nada é gravado e a tela diz qual faltou.
  - **Tokens:** o refresh token fica criptografado no banco; o access token, só em memória. Quem precisa dele chama `GoogleConnection.getAccessToken()`; chamadas simultâneas dividem uma renovação.
  - **Falhas:** `invalid_grant` (revogado ou expirado) ou `unauthorized_client` (token de outro cliente OAuth) apagam o token e viram `needs_reauth`, sem nova tentativa. Queda de rede, 5xx e 429 não mudam o estado.
  - **Desconectar:** apaga aqui primeiro e depois revoga no Google; se o Google não confirmar, a tela avisa.
- Três containers: `server` (que também serve o frontend), `caddy` (HTTPS) e um volume para SQLite e fotos. Backup diário do volume.
- Portas 80 e 443 na VPS compartilhada: o Caddy do painel as usa quando estão livres. Se outro proxy já é o dono delas (o painel do `district-zero` tem o seu), `deploy/compose.shared-proxy.yaml` deixa o painel sem porta publicada, atrás desse proxy, que faz o HTTPS. Ver [`docs/runbook/deploy.md`](runbook/deploy.md).
- O job `docker` do CI sobe a pilha de produção nos dois modos (`tools/deploy/smoke.mjs`).
- Publicar o app OAuth do Google "Em produção", para o refresh token não expirar em 7 dias.

## Pontos em aberto

- [ ] Limites e renovação do plano gratuito da API da Tuya Cloud: verificar antes de implementar (spike E11-02).
- [ ] Tuya: consulta periódica (proposta) ou assinar as mensagens de status da nuvem, que evitariam o polling (spike E11-02).
- [ ] Notificação de aniversário no celular para eventos criados pela API: testar (spike E9-01).
- [ ] Endpoints do Spotify disponíveis no modo Development: testar (spike E13-01).
- [ ] Ar-condicionado pela ConnectLife: testar quando o aparelho chegar (spike E12-01).
- [x] Login do tablet: decidido, senha. Recuperação de acesso: CLI `reset-password` no container, via SSH ou Tailscale, sem e-mail (E3-01). Comando: `node apps/server/dist/cli/main.js reset-password` (a senha vem de prompt oculto ou da entrada padrão, nunca de argumento).

## Diferenças entre os documentos

Onde o PRD (2026-12-14) e a arquitetura divergem, vale a arquitetura:

| Tema | PRD | Arquitetura (vale) |
| --- | --- | --- |
| Acesso do tablet | Tailscale entre tablet, PC e VPS | Tablet pelo domínio com login por senha; Tailscale só para PC e VPS |
| Tuya | Controle local (`tuyapi`) pelo Tailscale ou nuvem | Nuvem no MVP; local numa fase posterior |
| Pastas do monorepo | não define | `apps/web`, `apps/server`, `apps/agent`, `packages/shared` (ver `folder-structure.md`) |

Os documentos antigos do repositório `home-lab` (MQTT, RabbitMQ, Hub com filas, PostgreSQL) foram **substituídos** por este desenho mais simples: não implemente nada daquilo.
