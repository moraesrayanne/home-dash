# Componentes base no código (E2-04)

Os primitivos do [DS_06](design-system/DS_06_Componentes.dc.html) em `apps/web/src/components/`. Importe sempre de `components/index.js`. Cartões de conteúdo e telas ficam nas tarefas do E5 em diante.

| Componente | Papel | Estados cobertos |
| --- | --- | --- |
| `GlassCard` | Cartão de vidro (raio 28, padding 22, sem sombra) | normal; `busy` (carregando: `aria-busy` e aviso "Carregando", visível com movimento reduzido) |
| `PillButton` | Botão de pílula, `secondary` ou `primary`, com ícone opcional | normal, hover, pressionado, foco, `disabled`, `loading` (spinner no lugar do ícone; o texto fica e ganha "(carregando)") |
| `IconButton` | Botão redondo só com ícone; `label` obrigatório | normal, hover, pressionado, foco, `disabled`; `pressed` com `tone="star"` para favorito |
| `Toggle` | Interruptor (`role="switch"`), `lg` 56x32 e `sm` 46x26 | ligado, desligado, `pending` (spinner no botão, descrição "Enviando"), `disabled` |
| `Slider` | Controle de brilho (input range nativo) | normal, foco, `disabled`; `valueText` para leitor de tela |
| `Chip` | Etiqueta de status: `neutral`, `danger`, `warn`, `success` | ponto ou ícone mais texto |
| `Icon` | Ícones do desenho (`plus`, `check`, `alert`, `wifi-off`, `star`, `calendar`, `clock`, `refresh`, `inbox`) | `filled` para a estrela de favorito |
| `Skeleton`, `Spinner` | Carregando | animados; parados com movimento reduzido |
| `EmptyState` | Estado vazio: círculo com ícone, título, descrição e ação | vazio |
| `InlineAlert` | Banner discreto de falha de integração (`danger`) ou aviso (`warn`); fica dentro do cartão | erro |
| `BigNumber` | Numeral grande com a unidade sempre visível | com valor; sem leitura (traço, unidade mantida) |
| `Eyebrow` | Rótulo de seção em maiúsculas | normal e `hero` |

## Avisos na tela (E2-05)

O design não desenhou o aviso por cima da tela (RF-04); ele foi montado só com tokens e peças existentes (vidro, raio 14, borda por nível, ícone mais texto). Se a mantenedora desenhar outro, ajustar `ToastViewport`.

- **Fonte:** mensagem `notice` do servidor (`level`, `text`, `durationMs` opcional) ou `useNotify()` no próprio front (falha de comando, cena acionada). Os dois entram na mesma fila.
- **Fila:** no máximo 3 na tela (`MAX_VISIBLE`) e 8 esperando; repetido (mesmo nível e texto) é ignorado. Mais importante passa na frente: `error`, `warn`, `success`, `info`; com a tela cheia, um aviso mais importante que todos substitui o mais antigo dos menos importantes.
- **Tempo:** o do servidor, ou 4 s (`info`, `success`), 6 s (`warn`), 8 s (`error`). O relógio começa quando o aviso aparece, não quando entra na fila. Botão de dispensar com área de toque de 56 px.
- **Acessibilidade:** duas regiões vivas sempre montadas; `role="alert"` para `error`, `role="status"` para o resto. Nível sempre tem ícone mais texto.
- **Movimento reduzido:** sem a animação de entrada (e a regra global do `theme.css` zera o resto).

## Estado da conexão (E2-06)

Um aviso só, no cabeçalho de todas as abas (`ConnectionNotice`, em `apps/web/src/connection/`). O "reconectando" não foi desenhado: esta é a proposta, **a validar com a mantenedora**.

| Tempo sem conexão | Cabeçalho | Conteúdo |
| --- | --- | --- |
| até 3 s | nada | normal |
| de 3 a 15 s | `Chip` neutro, ícone `refresh`: "Reconectando ao servidor" | dados esmaecidos |
| 15 s ou mais | `Chip` `danger`, ícone `wifi-off`: "Sem conexão, mostrando os últimos dados" | dados esmaecidos |

- **Sem nenhum dado recebido**, o texto é "Sem conexão com o servidor", nada é esmaecido e cada cartão mostra o próprio estado (`InicioFull_SemInternet`).
- **Esmaecido** é o utilitário `stale-data` do `theme.css`: tira a saturação e escurece o vidro. Não usa opacidade, porque os textos já estão no limite de 4,5:1 e 95% de opacidade bastaria para reprová-los. A barra de abas e o cabeçalho não mudam.
- Uma tela não cria o próprio aviso de servidor fora do ar. Falha de **uma integração** (Google, Tuya) continua no cartão dela.

## Envio de fotos (E15-01)

A página `/fotos/enviar` (`apps/web/src/photos/`) é para o celular, em uma coluna de até 420 px, sem cabeçalho nem barra de abas. O design não a desenhou: esta é a proposta, só com tokens e componentes existentes, **a validar com a mantenedora**.

| Estado da foto | Como aparece |
| --- | --- |
| Na fila | `Chip` neutro: "Na fila" |
| Enviando | `Spinner` e "Enviando" |
| Salva | `Chip` `success`, ícone `check`: "Salva no painel" |
| Repetida | `Chip` neutro, ícone `info`: "Já estava no painel" |
| Erro | `Chip` `danger`, ícone `alert`: "Não enviada", com o motivo embaixo |

- As fotos vão uma de cada vez. O resumo ("2 de 5 concluídas") fica numa região viva, junto de uma barra de progresso.
- "Tentar de novo" só aparece quando repetir pode resolver (sem conexão, limite de envios), nunca para um arquivo corrompido.

## Configurações (E5-03)

Em `apps/web/src/settings/`, seguindo o [AzulConfig](azul/AzulConfig.dc.html): menu à esquerda, seção à direita, e no cabeçalho o botão de voltar e o título no lugar da saudação. Cada seção tem endereço: `/configuracoes/aparencia` (a primeira), `/configuracoes/conexoes` e `/configuracoes/sobre`. A engrenagem fica no rodapé de todas as abas.

| Tema | No design | No código | Motivo |
| --- | --- | --- | --- |
| Seções | Aparência, Notificações, Casa, PC, Sobre | Aparência, Conexões, Sobre | Só o que já funciona; Conexões não foi desenhada |
| Modo noite automático | ligado | desligado até ela ligar | Nada muda sozinho sem ela pedir |
| Rodapé, à esquerda | "Casa online" e "PC conectado" | vazio | Épicos pausados |
| Cabeçalho | 104 px, com o nome da casa e a cidade | 64 px, sem eles | O mesmo das outras telas ([`tokens.md`](tokens.md)) |
| Itens do menu | 52 px | 56 px | Alvo de toque |
| Título da seção | 24 px | `title-card`, 22 px | Não há token de 24 px |

- **Voltar** leva à última aba aberta; aberta direto pelo endereço, ao Início.
- **Foco:** vai para o título ao abrir e para a engrenagem ao voltar.
- **Aparência:** os três temas são botões de rádio; a escolha aparece na hora e volta à salva se o servidor recusar. O chip diz o tema que está na tela, que à noite pode ser o Noite.
- **Sobre:** versão do servidor, crédito das fontes de dados (em texto, porque o quiosque não tem como voltar de outro site) e sair, com confirmação.
- **Sem conexão:** a tela abre e não é esmaecida. Trocar o tema, conectar, desconectar e sair ficam desabilitados, com o motivo ao lado.
- **Seção nova:** acrescente em `settings/paths.ts` e no `router.tsx`, com `SettingsSection` e `SettingsBlock`.

## Conexões (E6-02)

Seção das Configurações (`apps/web/src/accounts/`). O `AzulConfig` não tem uma seção para contas: esta é a proposta, só com tokens e componentes existentes, **a validar com a mantenedora**. O endereço `/conexoes`, para onde o servidor devolve o login do Google, leva a ela com o mesmo aviso.

| Estado | `Chip` | Ação |
| --- | --- | --- |
| Sem credenciais no servidor | neutro, `info`: "Não configurado" | nenhuma |
| Desconectado | neutro, `info`: "Desconectado" | "Conectar conta" |
| Conectado | `success`, `check`: "Conectado" | "Desconectar", com confirmação |
| Revogado ou expirado | `warn`, `alert`: "Precisa reconectar" | "Reconectar conta" |

- **Erro no retorno do Google:** `InlineAlert` `warn` no cartão, com o motivo e o que fazer. Aparece uma vez; o endereço é limpo.
- **Confirmação:** "Cancelar" ocupa o lugar de "Desconectar", então um toque duplo cancela em vez de confirmar.
- **Aviso no cabeçalho** (`GoogleNotice`), em todas as abas, só em "Precisa reconectar": `Chip` `warn` "Google desconectado. Reconectar", que leva à seção. Dá lugar ao aviso de conexão com o servidor.

## Regras que valem para todos

- **Alvo de toque de 56 px** (`--touch-target`): o desenho continua com 36 a 52 px; um pseudo-elemento invisível amplia a área clicável (`TOUCH_TARGET` em `cx.ts`).
- **Foco visível**: contorno de 2 px em `text-accent`, só no teclado (`focus-visible`). O `accent` puro ficava em 2,2:1 no pico do brilho; o mínimo é 3:1.
- **Estados**: pressionado com opacidade .85 (sugestão do DS_12, que não desenhou hover, pressionado e foco); desabilitado com opacidade .4 (a mesma do design para "offline").
- **Ícone mais texto**: o ícone é decorativo (`aria-hidden`); o nome vem do texto ao lado ou de `label`. A cor nunca é o único sinal.
- **Movimento reduzido**: a regra global do `theme.css` para animações e transições; o spinner fica com o arco parado e o texto de carregamento aparece ao lado (no `Toggle` não cabe: a linha que o contém mostra "Enviando"). Regras e testes em [`quality.md`](../quality.md).
- **Sem biblioteca de componentes**: não há shadcn/ui nem Radix por ora. Os elementos são botões e inputs nativos, que já trazem teclado e leitor de tela, e o design é muito próprio. Se um componente futuro (diálogo, menu) precisar de comportamento complexo, aí se avalia o Radix.

## Cartões do Início (E5-02)

A grade e os cinco cartões ficam em `apps/web/src/home/`. Cada cartão tem a sua pasta em `home/cards/<nome>/` (`seu-dia`, `clima`, `spotify`, `casa`, `tarefas`) com dois arquivos: `<Nome>Card.tsx` (esqueleto, vazio e erro, já prontos) e `<Nome>Content.tsx` (o conteúdo, a ser preenchido pelo épico do cartão, sem mexer nos estados).

- **Contrato:** todo cartão recebe `{ status, data, mode, onRetry }`. `status` é `loading`, `empty`, `error`, `ready` ou `soon`. O `soon` mostra "Em breve" e vale para os cartões cuja integração ainda não existe (hoje, Spotify e Sua casa). O `CardShell` desenha a moldura e o estado.
- **Erro:** aviso discreto (`InlineAlert`) dentro do cartão; os outros seguem. O botão de tentar de novo só aparece se houver `onRetry`.
- **Status vindo do hub:** um cartão com conteúdo real lê `status`, `data` e `cause` da integração (no Clima eles vêm de uma requisição do próprio aparelho, veja abaixo). Os que ainda são provisórios seguem a regra antiga: com mensagem recebida o cartão fica `ready` (e continua assim se a conexão cair); sem mensagem fica `loading` e passa a `error` quando o cliente WebSocket desiste (`offline`).
- **Modo da tela** (`home-mode.ts`): `loading` (todos carregando), `offline` (sem internet, com o chip no cabeçalho), `night` (das 21h às 4h59 em America/Sao_Paulo) e `day`. Dia livre e dia cheio não são modos: vêm do status e do conteúdo dos cartões.
- **Ver os estados no navegador:** em desenvolvimento, `/?estado=carregando`, `sem-internet`, `dia-livre`, `dia-cheio`, `noite` ou `um-com-erro`. Para o Clima há também `clima-sol` (e as outras variações), `clima-antigo`, `clima-simulado`, `clima-local-aguardando`, `clima-local-pedindo`, `clima-local-indisponivel` e `clima-local-bloqueado`, com leituras inventadas (`weather-samples.ts`). Para o Seu dia, `dia-normal`, `agora`, `muitos`, `dia-todo`, `so-dia-todo`, `varios-dia-todo`, `fim`, `fim-sem-amanha`, `vazio`, `sobrepostos`, `texto-longo`, `parcial`, `parcial-vazio`, `antigo`, `reconectar`, `desconectado`, `sem-acesso`, `nao-configurado`, `erro` e `carregando` (sempre com o prefixo `dia-`), com eventos inventados e o relógio do cartão parado na hora do design (`day-samples.ts`). Para as Tarefas, `tarefas-normal`, `muitas`, `texto-longo`, `desfazer`, `tudo-feito`, `vazio`, `erro`, `carregando`, `antigo`, `reconectar`, `desconectado`, `sem-acesso` e `nao-configurado` (sempre com o prefixo `tarefas-`), com tarefas inventadas (`task-samples.ts`). Nas prévias os toques não enviam nada.

## Cartão Seu dia (E6-04)

Em `home/cards/seu-dia/`. Segue o [DS_07](design-system/DS_07_Cartao_SeuDia.dc.html). É só leitura: o único controle é o botão que leva a Conexões, quando a conta pede. A regra do que é agora, depois e amanhã fica em `day.ts`, sem nada de tela.

| Situação | O que o cartão mostra |
| --- | --- |
| evento em andamento | destaque "Agora · termina em 20 min", com a barra de progresso |
| nenhum em andamento | destaque "A seguir · em 45 min" |
| nada mais com horário hoje | "Nada mais por hoje" (ou "Nenhum horário marcado hoje"), o primeiro de amanhã e os concluídos |
| nenhum evento hoje | "Dia livre" |
| `stale` | a agenda e "Atualizado às 08:10"; se a causa é a conta, também "Reconectar conta" |
| `partial` | a agenda e "Algum calendário não foi lido." |
| sem agenda por causa da conta | o motivo e o botão que leva a Conexões, como em Tarefas |
| `error` sem dados | "Agenda desconectada" |

- **Vários em andamento:** o destaque é o que começou por último (a reunião dentro de um bloco maior). Os outros ficam na lista com "Agora, até 13:00".
- **Virada do dia:** um evento que começou ontem tem "ontem" no lugar da hora; um que passa da meia-noite diz "Até amanhã, 02:00" e não se repete em "Amanhã". Um evento com horário que ocupa o dia inteiro conta como de dia todo.
- **Relógio:** o cartão se refaz a cada minuto, em America/Sao_Paulo.
- **Cor da barra:** a do calendário no Google, clareada só o necessário para ter 3:1 contra o cartão (`event-color.ts`). O nome do calendário vem escrito em cada linha da lista de hoje.

O que muda em relação ao design, **a validar com a mantenedora**:

| Tema | No design | No código | Motivo |
| --- | --- | --- | --- |
| Rodapé | aniversários | "Amanhã": 2 linhas e "Mais N compromissos" (1 linha com aviso ou mais de um evento de dia todo) | Aniversários pausados |
| Início do degradê do destaque | `rgba(63,127,240,.92)` | `rgb(58 117 221 / 0.92)` | Texto branco com 4,5:1 |
| Evento concluído | opacidade .5 | `text-secondary` e o "check" da tela Noite | 4,5:1 e estado sem depender da cor |
| Dia livre | "Próximo" | "Amanhã" | O mesmo rodapé dos outros estados |
| Dia todo | uma faixa | até 2 faixas (1 com aviso); as outras abrem a lista de hoje | |
| Erro | "Reconectar" e a última sincronização | sem botão nem hora | Não há comando para pedir a agenda de novo; com hora conhecida o cartão mostra a agenda antiga |

## Cartão Clima (E8-02)

Em `home/cards/clima/`. Segue o [DS_08](design-system/DS_08_Cartao_Clima.dc.html), com estas decisões da mantenedora (2026-12-22): crédito da Open-Meteo na primeira linha; sem UV, visibilidade, fase da lua e selos de alerta.

| Situação | O que o cartão mostra |
| --- | --- |
| lendo a posição, ou esperando a resposta | carregando (erro, se a conexão já foi dada como perdida) |
| pergunta do navegador aberta | "De onde você quer ver o clima?" e o que falta fazer, sem botão |
| localização negada, ou sem posição nenhuma | a mesma pergunta, com o motivo e o botão de localização |
| `ok` | o clima |
| `stale` com dados, ou leitura com 1 hora ou mais | o clima e "Atualizado às 08:10", com ícone |
| `error` sem dados, ou o nosso servidor sem responder | "Clima indisponível" e o botão de tentar de novo |
| `simulated` | o clima e "Dados simulados" no lugar do crédito |

- **De onde vem:** `apps/web/src/weather` pede o clima do lugar do aparelho enquanto o Início está aberto e o mantém ao trocar de aba. Os cartões que vêm do hub usam `latestState` (`ws/latest-state.ts`), que escolhe o mais recente entre o `snapshot` e a mensagem do módulo.
- **Fundo:** `--weather-bg-<variação>` no `theme.css`, aplicado pelo utilitário `weather-glass` sobre o `bg-glass`. Sem conexão, o `stale-data` cobre a cor como nos outros cartões.
- **Neve:** não foi desenhada. Usa o fundo da neblina e a nuvem da chuva com flocos, **a validar com a mantenedora**.
- **Horas:** no fuso do aparelho, porque a previsão é do lugar onde ele está. O relógio e o resto do painel seguem America/Sao_Paulo.
- **"Agora":** repete a leitura atual; se ela é antiga, mostra a previsão desta hora.
- **Chance de chuva:** só quando chove (chuva, noite com chuva e tempestade), para a hora em andamento.
- **Cidade (E8-05):** o nome do município onde o aparelho está, como no design. Enquanto o servidor não o sabe, "Sua localização". Um nome comprido é cortado com reticências; o leitor de tela lê o nome inteiro.
- **Crédito:** com o nome da cidade, "Open-Meteo.com · OpenStreetMap", cada um com o seu link. Sem ele, "Dados: Open-Meteo.com". O "Dados:" sai do desenho para dar espaço ao nome.
- **Link do crédito:** com mouse ou teclado abre outra aba. Com toque ou caneta não abre nada, porque no quiosque não haveria como voltar: um aviso na tela mostra o crédito.

## Cartão Tarefas (E7-03)

Em `home/cards/tarefas/`, com o estado em `apps/web/src/tasks/`. Segue o [DS_11](design-system/DS_11_Cartao_Tarefas.dc.html) e desenha a própria moldura, sem o `CardShell`. O que muda em relação ao design, **a validar com a mantenedora**:

| Tema | No design | No código | Motivo |
| --- | --- | --- | --- |
| Altura da linha | 46 px, "mínimo" | 56 px | A linha inteira é o alvo de toque, sem invadir a vizinha |
| Borda da caixa | `white-a28` | `white-a60` | 3:1, como no campo de texto |
| Texto concluído | opacidade .6 | `text-secondary` riscado | 4,5:1 |
| Carregando | bloco no lugar do título | título visível | Igual aos outros quatro cartões |
| Erro | "Tentar de novo" | sem botão | Ainda não há comando para pedir a lista de novo |
| Desfazer, voltar, dado antigo, conta do Google | não desenhados | no cabeçalho ou logo abaixo dele | |
| Nova tarefa | campo dentro do cartão da Agenda (`Ag_tk_nova`) | janela no topo da tela, no estilo do `Ag_NovoCompromisso` | No Início o cartão fica onde o teclado virtual abre |

- **Concluir:** a tela muda no toque. A linha fica 0,7 s no lugar antes de descer, para nenhuma outra entrar embaixo do dedo, e "Desfazer" aparece por 6 s. Tocar numa concluída reabre.
- **Espera pelo servidor:** uma lista que ainda não traz a mudança é ignorada. Em 10 s sem confirmação, ou com um aviso de erro junto de uma lista sem a mudança, a tela volta atrás. Vai um comando por vez para cada tarefa: desfazer cedo espera a resposta do primeiro.
- **Sem conexão**, ou com o Google a reconectar, nada muda e um aviso explica.
- **Nova tarefa:** a janela só fecha quando a lista traz uma tarefa nova com aquele título; se falhar, o texto continua lá.
- **Alvo do "+" e do "Desfazer":** 56 px, deslocado 6 px para cima (`HEADER_TARGET`), para terminar onde a primeira linha começa.
