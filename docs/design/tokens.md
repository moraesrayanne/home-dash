# Tokens do design system

Tokens extraídos de [`design-system/`](design-system/) (DS_02 a DS_05) para a tarefa **E2-01**, sem precisar abrir os `.dc.html`. Os valores são os literais do design (direção **Azul**, quadro de 1280 x 800). Em caso de dúvida, vale o arquivo de origem indicado em cada seção.

> [!NOTE]
> Regra do design system: use os tokens, não escreva cores soltas. Não há sombras externas (sem elevação); só anéis internos e anéis de seleção.

## Cores ([DS_02](design-system/DS_02_Cores.dc.html))

### Fundo da tela

| Token | Valor | Uso |
| --- | --- | --- |
| `bg-top` | `#050B1A` | Topo do degradê vertical |
| `bg-bottom` | `#0A1A3A` | Base do degradê; ícone sobre o play branco |
| `bg-glow-1` | `rgba(45,120,230,.55)` | Radial `ellipse at 12% 42%`, transparente em 55% |
| `bg-glow-2` | `rgba(59,130,246,.38)` | Radial `ellipse at 92% 10%`, transparente em 48% |
| `bg-glow-3` | `rgba(30,90,200,.42)` | Radial `ellipse at 88% 98%`, transparente em 50% |
| `bg-blob-1` | `rgba(45,120,230,.62)` | Mancha 400x400 em (-70, 330), blur 64px |
| `bg-blob-2` | `rgba(59,130,246,.48)` | Mancha 340x340 em (880, 40), blur 64px |
| `bg-blob-3` | `rgba(37,99,235,.46)` | Mancha 280x280 em (500, 540), blur 64px |
| `bg-blob-4` | `rgba(20,70,170,.55)` | Mancha 320x320 em (1000, 600), blur 64px |

Composições:

```css
/* screen-bg */
background:
  radial-gradient(ellipse at 12% 42%, rgba(45,120,230,.55), transparent 55%),
  radial-gradient(ellipse at 92% 10%, rgba(59,130,246,.38), transparent 48%),
  radial-gradient(ellipse at 88% 98%, rgba(30,90,200,.42), transparent 50%),
  linear-gradient(#050B1A, #0A1A3A);

/* glass-card */
background:
  radial-gradient(120% 70% at 6% 0%, rgba(255,255,255,.07), transparent 55%),
  linear-gradient(145deg, rgba(255,255,255,.07), rgba(255,255,255,.025));

/* hero (cartão de evento) */
background: linear-gradient(135deg, rgba(58,117,221,.92), rgba(30,79,207,.88));

/* empty-circle (ilustração dos estados vazios) */
background: radial-gradient(circle, rgba(79,147,255,.28), rgba(79,147,255,.04));
border: 1px solid rgba(255,255,255,.12);
```

### Texto

| Token | Valor | Uso |
| --- | --- | --- |
| `text-primary` | `#F2F5FA` | Títulos, nomes, valores |
| `text-secondary` | `#C8D4E6` | Legendas, eyebrows, horários, descrições |
| `text-soft` | `#C9D6EA` | Eyebrow do cabeçalho, nome do serviço, textos de ajuda |
| `text-chip` | `#D2E3FB` | Chips; eyebrow do cartão Spotify; ícone de calendário |
| `text-nav` | `#D0DBEB` | Itens de navegação inativos; ícone de configurações |
| `text-accent` | `#B9D5FF` | Linha de dispositivo do Spotify; botões ativos (aleatório/repetir) |
| `text-on-accent` | `#FFFFFF` | Texto sobre o preenchimento translúcido (item ativo da navegação) |
| `text-on-hero` | `#FFFFFF` | Texto e progresso do destaque do Seu dia; escuro em Floresta e Noite |
| `text-on-accent-solid` | `#FFFFFF` | Visto e botão sobre `accent` cheio; escuro em Floresta e Noite |
| `text-on-white` | `#0A1A3A` | Ícone sobre o botão play branco |

### Acento

| Token | Valor | Uso |
| --- | --- | --- |
| `accent` | `#4F93FF` | Toggle ligado, slider e progresso, ponto do chip, spinner |
| `accent-blue` | `#3B82F6` | Caixa de tarefa concluída |
| `accent-fill-primary` | `rgba(59,130,246,.42)` | Botão primário (`.pill2.p`), com anel interno `rgba(255,255,255,.18)` |
| `accent-fill-nav` | `rgba(59,130,246,.38)` | Item ativo da navegação, com o mesmo anel interno |
| `hero-from` / `hero-to` | `rgba(58,117,221,.92)` / `rgba(30,79,207,.88)` | Degradê 135 graus do hero. No design o início é `rgba(63,127,240,.92)`, escurecido na E6-04 para 4,5:1 |
| `hero-track` | `rgba(255,255,255,.28)` | Trilho do progresso no hero |
| `dialog-from` / `dialog-to` | `rgba(40,70,130,.55)` / `rgba(15,30,70,.65)` | Degradê das janelas (`dialog-surface`) |

### Status

| Token | Valor | Uso |
| --- | --- | --- |
| `star` | `#F4D58A` | Estrela de favorito; chip "Cena" |
| `warn` | `#FAE2BE` | Categoria Saúde; destaque de dia todo/feriado |
| `warn-fill` / `warn-border` | `rgba(240,179,95,.14)` / `rgba(240,179,95,.30)` | Aviso de dia todo |
| `warn-icon` | `#FAD69F` | Ícone do aviso de dia todo |
| `danger` | `#FF7A7A` | Ponto "Offline"; selo de dispositivo sem conexão |
| `danger-text` | `#FFD6D6` | Texto de chips e alertas de erro |
| `danger-text-soft` | `#FFDCDC` | Texto do banner "Não foi possível desligar" |
| `danger-icon` | `#FFB0B0` | Ícones de alerta e de sem conexão |
| `danger-fill-14` | `rgba(255,122,122,.14)` | Banner de comando falhou |
| `danger-fill-16` | `rgba(255,122,122,.16)` | Chip "Sem conexão com a internet" |
| `danger-fill-18` | `rgba(255,122,122,.18)` | Chip "Offline" |
| `danger-fill-20` | `rgba(255,122,122,.20)` | Selo de alerta do clima |
| `danger-border-28` / `-30` / `-32` | `rgba(255,140,140,.28 / .30 / .32)` | Bordas do banner, do chip de internet e do selo de alerta |
| `success` | `#5EE0A0` | Aniversário de hoje; dispositivo ligado |
| `success-text` | `#CEF7E2` | Texto "hoje" no aniversário do dia |
| `success-icon` | `#7CE8B4` | Check de "tudo concluído" |
| `success-fill-12` / `-16` | `rgba(94,224,160,.12 / .16)` | Aniversário de hoje; círculo "Tudo feito por hoje" |
| `success-border-30` / `-35` | `rgba(94,224,160,.30 / .35)` | Bordas correspondentes |
| `muted-dot` | `#7C8FAD` | Ponto "Tudo desligado"; lâmpada desligada |
| `info-icon` | `#BCD5FF` | Ícone de dispositivo em lista |

### Categorias de evento (barra lateral)

| Token | Valor | Categoria |
| --- | --- | --- |
| `cat-work` | `#8FB8E8` | Trabalho |
| `cat-health` | `#F0B35F` | Saúde |
| `cat-personal` | `#6FD3C2` | Pessoal |
| `cat-family` | `#F29BC4` | Família |

### Lâmpada: cores favoritas

| Token | Valor | Nome |
| --- | --- | --- |
| `swatch-1` | `#F2D9A4` | Branco quente (padrão) |
| `swatch-2` | `#E6EEF2` | Branco frio |
| `swatch-3` | `#9DBCE3` | Azul |
| `swatch-4` | `#A58BE0` | Roxo |
| `swatch-5` | `#D99A97` | Rosa |
| `swatch-ring-gap` / `swatch-ring` | `#0B1A36` / `#F2F5FA` | Anéis do swatch selecionado (2px e 4px) |

### Marca e ilustração

| Token | Valor | Uso |
| --- | --- | --- |
| `spotify-green` | `#1ED760` | Logo do Spotify |
| `cover-sky` / `cover-sky-2` | `#F6B48F` / `#C9637A` | Capa do álbum (ilustração): céu |
| `cover-sea` / `cover-sea-2` | `#3E8C9A` / `#1F4E6B` | Capa do álbum: mar |
| `cover-sun` | `#FFE9B8` | Capa do álbum: sol |

### Brancos translúcidos (sobre o vidro)

| Token | Valor | Uso |
| --- | --- | --- |
| `white-a025` | `rgba(255,255,255,.025)` | Fim do degradê do vidro |
| `white-a05` | `rgba(255,255,255,.05)` | Fundo da barra de navegação |
| `white-a06` | `rgba(255,255,255,.06)` | Botão secundário (`.pill2`), skeleton, evento encerrado |
| `white-a07` | `rgba(255,255,255,.07)` | Início do degradê do vidro; círculo de ícone vazio |
| `white-a08` | `rgba(255,255,255,.08)` | Botão "+" de tarefa; divisor superior da navegação |
| `white-a10` | `rgba(255,255,255,.10)` | Divisor interno de cartão |
| `white-a12` | `rgba(255,255,255,.12)` | Borda do cartão de vidro e da navegação |
| `white-a14` | `rgba(255,255,255,.14)` | Trilho do slider de brilho; borda do botão "+" |
| `white-a16` | `rgba(255,255,255,.16)` | Trilho do progresso do Spotify; borda do `.pill2` |
| `white-a18` | `rgba(255,255,255,.18)` | Anel interno do botão primário e do item ativo |
| `white-a20` | `rgba(255,255,255,.20)` | Toggle desligado; anel do swatch; divisor da previsão |
| `white-a25` | `rgba(255,255,255,.25)` | Barra de rolagem; slider em 0% |
| `white-a28` | `rgba(255,255,255,.28)` | Borda da caixa de tarefa pendente; trilho no hero |
| `white-a30` | `rgba(255,255,255,.30)` | Círculo tracejado do estado vazio de dispositivos |
| `white-a60` | `rgba(255,255,255,.60)` | Borda de campo de texto; não vem do design: é o menor valor com 3:1 contra o cartão (#149) |
| `white-a75` / `-a85` / `-a88` / `-a90` | `rgba(255,255,255,.75 / .85 / .88 / .90)` | Textos auxiliares do clima, rótulo de hora, linha Máx/Mín |
| `ink-a50` / `ink-a55` | `rgba(5,11,26,.50 / .55)` | Caixa do ícone da lâmpada; fundo de chips |

### Clima: ícones

| Token | Valor |
| --- | --- |
| `weather-sun` | `#FFD25A` |
| `weather-sun-hot` | `#FF9F43` |
| `weather-moon` | `#F4E7B8` |
| `weather-cloud` | `#D5DEEC` |
| `weather-cloud-2` | `#C5D3E6` |
| `weather-cloud-storm` | `#8E9CB8` |
| `weather-drop` | `#6AB0FF` |
| `weather-fog-1` / `weather-fog-2` | `#C9D3E2` / `#D5DEEA` |
| `weather-night-cloud` | `#9FB0CC` |
| `weather-bolt` | `#FFD25A` |

### Clima: fundo do cartão por condição

`sem_dados` e `carregando` usam o vidro padrão.

| Condição | Fundo |
| --- | --- |
| `sol` | `radial-gradient(circle at 88% 8%, rgba(255,206,110,.30), rgba(255,206,110,0) 42%), linear-gradient(160deg, rgba(59,130,246,.34), rgba(37,99,235,.10))` |
| `parcial` | `radial-gradient(circle at 88% 8%, rgba(255,206,110,.16), transparent 40%), linear-gradient(160deg, rgba(59,130,246,.30), rgba(37,99,235,.10))` |
| `nublado` | `linear-gradient(160deg, rgba(120,145,185,.30), rgba(70,95,140,.10))` |
| `chuva` | `linear-gradient(160deg, rgba(70,110,170,.36), rgba(30,60,120,.16))` |
| `tempestade` | `radial-gradient(circle at 88% 8%, rgba(255,210,100,.18), transparent 38%), linear-gradient(160deg, rgba(100,80,170,.40), rgba(40,35,100,.20))` |
| `neblina` | `linear-gradient(160deg, rgba(150,165,190,.28), rgba(90,105,135,.10))` |
| `calor` | `radial-gradient(circle at 88% 8%, rgba(255,206,110,.34), transparent 42%), linear-gradient(160deg, rgba(255,140,60,.30), rgba(200,70,40,.12))` |
| `noite` | `radial-gradient(circle at 88% 8%, rgba(190,200,255,.22), transparent 42%), linear-gradient(160deg, rgba(99,102,241,.34), rgba(30,41,120,.16))` |
| `noitechuva` | `linear-gradient(160deg, rgba(70,80,160,.36), rgba(25,30,90,.20))` |
| `neve` | O mesmo da `neblina` (a neve não está no design; E8-02) |

## Tipografia ([DS_03](design-system/DS_03_Tipografia.dc.html))

Fonte: **Geist** (pesos 300, 400, 500, 600, 700); números tabulares em **Geist Mono** onde indicado. Letter-spacing base da tela: `-0.08px` (botões e navegação usam `normal`). "normal" em line-height significa `line-height: normal` (Geist ~ 1,27 vezes o tamanho), não um número fixo.

| Token | Tam / peso | Line-height | Letter-spacing | Cor | Uso |
| --- | --- | --- | --- | --- | --- |
| `display-clock` | 64 / 500 | 64px | -1.92px | `text-primary` | Relógio do cabeçalho (tabular) |
| `display-temp` | 64 / 300 | 64px | -1.92px | `text-primary` | Temperatura atual |
| `heading-greeting` | 36 / 600 | 39.6px | -0.72px | `text-primary` | Saudação |
| `title-card` | 22 / 600 | 28px | -0.08px | `text-primary` | Título de cartão |
| `title-track` | 22 / 600 | 25.3px | -0.44px | `text-primary` | Faixa (1 linha, reticências) |
| `title-state-xl` | 20 / 600 | 26px | -0.08px | `text-primary` | Erro do Seu dia (exceção) |
| `hero-title` | 20 / 700 | 24px | -0.08px | `text-on-accent` | Evento no hero |
| `title-state` | 19 / 600 | 25px | -0.08px | `text-primary` | Estados vazio/erro |
| `title-state-sm` | 18 / 600 | 23px | -0.08px | `text-primary` | Erro do Clima (exceção) |
| `subtitle-strong` | 16 / 600 | 21px | -0.08px | `text-primary` | Dispositivo (1 lâmpada) |
| `value-hour` | 16 / 500 | 21px | -0.08px | `text-primary` | Temperatura por hora (tabular) |
| `body-lg-strong` | 15 / 600 | 19px | -0.08px | `text-primary` | Cidade; dispositivo em lista |
| `body-lg-medium` | 15 / 500 | 19px | -0.08px | `text-primary` | Condição do clima |
| `event-name` | 15 / 600 | 18.75px | -0.08px | `text-primary` | Evento na lista |
| `task-text` | 15 / 500 | 18px | -0.08px | `text-primary` | Tarefa (quebra em 2+ linhas) |
| `body` | 14 / 400 | 18px | -0.08px | `text-secondary` | Data, artista, descrições |
| `body-on-card` | 14 / 400 | 18px | -0.08px | `text-primary` | Linhas de aniversário |
| `body-strong` | 14 / 600 | 18px | -0.08px | `text-primary` | Nome em aniversário |
| `body-state` | 14 / 400 | 19.6px | -0.08px | `text-secondary` | Descrição de estado vazio |
| `nav-label` | 14 / 500 | normal | normal | `text-nav` | Navegação (ativo: 600, `text-on-accent`) |
| `caption` | 13 / 400 | 17px | -0.08px | `text-secondary` | Subtítulos e apoio |
| `caption-time` | 13 / 400 | 17px | -0.08px | `text-secondary` | Horário (coluna de 44px, tabular) |
| `caption-strong` | 13 / 600 | 17px | -0.08px | `text-primary` | Contadores, brilho (tabular) |
| `caption-state` | 13 / 400 | 18.2px | -0.08px | `text-secondary` | Descrição de estados |
| `button` | 13 / 600 | 36px | normal | `text-primary` | Botões `.pill2` |
| `meta-sm` | 12 / 400 | 16px | -0.08px | `text-secondary` | Subtítulo de dispositivo, tempo da faixa |
| `hour-label` | 12 / 500 | 16px | -0.08px | `white-a88` | Hora na previsão |
| `chip` | 12 / 500 | 26px | -0.08px | `text-chip` | Chip de status |
| `badge` | 12 / 600 | 26px | -0.08px | `danger-text` | Selo de alerta |
| `eyebrow` | 11 / 600 | 14px | 1.54px (.14em) | `text-secondary` | Rótulo de seção, MAIÚSCULAS |
| `eyebrow-hero` | 11 / 700 | 14px | 1.32px (.12em) | `text-on-accent` | Rótulo do hero, MAIÚSCULAS |

Regras: `tabular-nums` no relógio, contadores, horários, temperaturas por hora e tempo da faixa; textos longos de faixa, dispositivo e evento truncam em 1 linha com reticências; texto de tarefa quebra, nunca trunca.

## Espaçamento, raios e efeitos ([DS_04](design-system/DS_04_Espacamento.dc.html))

### Escala de espaçamento

`2`, `4`, `6`, `7` (exceção: Spotify e coluna direita do clima), `8`, `10`, `12`, `14`, `16`, `18`, `20`, `22`, `28`, `32` px. Valores fora desta lista não existem no design.

| Valor | Onde |
| --- | --- |
| 2 | Gap mínimo (lista de dispositivos) |
| 4 | Gap do hero; margem inferior do cabeçalho de tarefas |
| 6 | Ícone e texto pequeno; gap dos controles do Spotify |
| 8 | Ícone e rótulo; gap de lista de botões |
| 10 | Gap do bloco de aniversários; padding vertical do banner |
| 12 | Gap padrão ícone e texto em listas |
| 14 | Gap interno do Seu dia e da lista de eventos |
| 16 | Gap entre cartões da mesma coluna |
| 18 | Gap da tela (cabeçalho, grade, navegação) e entre colunas |
| 20 | Padding superior e lateral de cartões; gap do cabeçalho |
| 22 | Padding horizontal de cartões; padding do Seu dia |
| 28 | Margem superior da tela |
| 32 | Margem lateral da tela |

### Tamanhos de ícone

14, 16, 18, 20, 22, 24, 38 (clima principal), 60 (ilustração de estado vazio, círculo), 76 (capa do álbum) px. Uso: 18 na navegação e alertas; 22 no cabeçalho de cartão e controles principais; 24 em caixa de tarefa e spinner.

### Áreas de toque

| Tamanho | Elemento |
| --- | --- |
| 44 x 44 | Botão de ícone padrão (`.ib`) |
| 52 x 52 | Play/pausa (círculo branco) |
| 40 x 40 | Aleatório/repetir (`.sp-ib`); item da navegação (altura) |
| 36 x 36 | Botão "+" de tarefa, estrela de favorito, altura do pill |
| 56 x 32 / 46 x 26 | Toggles (1 lâmpada / lista) |

> [!NOTE]
> O CONTRIBUTING exige alvos de 56 px. O design usa 44, 40 e 36 px em vários botões: a E2-01 e as tarefas de tela devem decidir como reconciliar (ampliar a área clicável sem mudar o desenho).

### Raios

| Token | Valor | Uso |
| --- | --- | --- |
| `radius-pill` | 999px | Chips, selos |
| `radius-circle` | 50% | Botões de ícone, swatches, play, thumb |
| `radius-nav` | 30px | Container da navegação |
| `radius-card` | 28px | Cartões de vidro |
| `radius-hero` | 22px | Hero do evento |
| `radius-nav-item` | 20px | Item da navegação |
| `radius-button` | 18px | Botão `.pill2` |
| `radius-toggle-lg` | 16px | Toggle 56x32 |
| `radius-tile` | 14px | Caixa do ícone da lâmpada, capa, banner de erro |
| `radius-toggle-sm` | 13px | Toggle 46x26 |
| `radius-highlight` | 12px | Destaque de aniversário de hoje |
| `radius-checkbox` | 8px | Caixa de tarefa 24x24; skeleton |
| `radius-track` | 3px | Slider de brilho (altura 6), barra de categoria |
| `radius-bar` | 2px | Barra de progresso (altura 4), barra lateral do evento (3px) |

### Efeitos, bordas e animações

| Token | Valor |
| --- | --- |
| `glass-blur` | `backdrop-filter: blur(22px) saturate(140%)` (cartões e navegação) |
| `blob-blur` | `filter: blur(64px)` |
| `border-hairline` | `1px solid rgba(255,255,255,.12)` |
| `divider` | `1px solid rgba(255,255,255,.10)` (previsão por hora: `.2`) |
| `shadow` | nenhuma sombra externa |
| `ring-inset` | `box-shadow: inset 0 0 0 1px rgba(255,255,255,.18)` |
| `swatch-ring-selected` | `box-shadow: 0 0 0 2px #0B1A36, 0 0 0 4px #F2F5FA` |
| `swatch-ring-default` | `box-shadow: inset 0 0 0 1px rgba(255,255,255,.2)` |
| `scroll-fade` | `mask-image: linear-gradient(#000 calc(100% - 26px), transparent)` |
| `scrollbar` | `scrollbar-width: thin; scrollbar-color: rgba(255,255,255,.25) transparent; padding-right: 8px` |
| `skeleton` | `linear-gradient(90deg, .06, .16, .06)`, `background-size: 200%`, `1.6s linear infinite`; raio 8px |
| `spinner` | `rotate 360deg`, `1s linear infinite`; 24px, trilho `.2`, arco `#4F93FF` 3px |
| `opacity-done` | `.6` (tarefa concluída); `.5` (evento encerrado) |
| `opacity-pending` | `.5` (controles enquanto o comando é enviado); `.4` (desligada/offline) |

> [!NOTE]
> A E2-01 deve respeitar `prefers-reduced-motion` nas animações de skeleton e spinner (CONTRIBUTING), o que o design não descreve.

## Layout ([DS_05](design-system/DS_05_Layout.dc.html))

Quadro de 1280 x 800. Tela cheia: `display:flex; flex-direction:column; gap:18px; padding:28px 32px 20px; width:1280; height:800; overflow:hidden`.

| Bloco | Posição | Tamanho |
| --- | --- | --- |
| Cabeçalho | y 28 | 1216 x 104 (alinhado embaixo) |
| Grade de cartões | 3 colunas, gap 18 | altura 551 (flex 1) |
| Navegação | y 719 | 1216 x 61 (pill 513 x 52, engrenagem 44) |

Orçamento vertical: 28 + 104 + 18 + 551 + 18 + 61 + 20 = 800.

Grade: `display:grid; grid-template-columns: repeat(3, minmax(0,1fr)); gap:18px`. Cada coluna tem 393,33 px e é `flex column` com `gap:16px`.

| Coluna | Cartões |
| --- | --- |
| 1 (x 32) | Seu dia (551) |
| 2 (x 443,33) | Clima (272, fixo) e Spotify (263, flex 1) |
| 3 (x 854,67) | Sua casa (262, fixo) e Tarefas (273, flex 1) |

| Cartão | Padding | Gap interno |
| --- | --- | --- |
| Seu dia | 22 (todos os lados) | 14 |
| Clima | 20 22 16 | space-between |
| Spotify | 20 22 18 | space-between |
| Sua casa | 20 22 (lista: 20 22 14) | space-between (lista: 2) |
| Tarefas | 20 22 14 | 4 |

Cabeçalho: `height:104; flex-shrink:0; display:flex; align-items:flex-end; justify-content:space-between`. Navegação: três colunas (300 px, pill centralizado, 300 px), engrenagem à direita, borda superior `1px rgba(255,255,255,.08)`, padding-top 6.

> [!NOTE]
> No código, o cabeçalho tem 64 px e a linha acima do menu tem 18 px dos dois lados (decisão da mantenedora, 2026-12-22). Os 104 px do design contam com o nome da casa e a cidade, que ainda não estão no painel; sem eles sobrava um vazio no topo. Se esses textos entrarem, reveja a altura.

Os cartões isolados (`Inicio_*`) têm alturas 558 / 270 / 280 só para visualização; vale 551 / 263 / 273 da tela cheia.

## Pendências para a E2-01

- Os temas **Floresta** e **Noite** do `AzulConfig` entraram na E5-04. Os tokens acima são os do Azul; o que os outros mudam está em [`theme.md`](theme.md).
- DS_06 a DS_12 (componentes, cartões e regras) detalham o uso; consulte-os para estados e comportamentos.
