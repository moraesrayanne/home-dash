# Qualidade: acessibilidade e movimento

Regras que todo componente e toda tela cumprem, e como conferir. Base: requisitos do [PRD](prd.md) (contraste de 4,5:1 e alvos de 56 px). A auditoria de cada aba ([E16-01](https://github.com/moraesrayanne/home-dash/issues/101)) registra os resultados neste mesmo arquivo.

## Regras

| Tema | Regra | Onde está no código |
| --- | --- | --- |
| Contraste de texto | 4,5:1 ou mais, também sobre os preenchimentos de estado (chip, alerta, botão) | tokens em `theme/theme.css`, medidos em `theme/contrast.test.ts` |
| Contraste de ícone e foco | 3:1 ou mais | idem |
| Alvo de toque | 56 x 56 px ou mais, mesmo com o desenho menor | `TOUCH_TARGET` em `components/cx.ts` |
| Foco visível | Contorno de 2 px em `text-accent`, no teclado | `FOCUS_RING` em `components/cx.ts` |
| Movimento reduzido | Nenhuma animação ou transição roda | regra global em `theme/theme.css` |
| Carregando | Sempre dito em texto; o spinner nunca é o único sinal | `label` do `Spinner`, `busyLabel` do `GlassCard`, `loadingLabel` do `PillButton`, `pendingLabel` do `Toggle` |
| Estado | Ícone mais texto; a cor nunca é o único sinal | `Chip`, `InlineAlert`, `EmptyState` |

Detalhes que valem para telas novas:

- **Controle novo:** use os componentes base. Se precisar de um `button` ou link próprio, aplique `FOCUS_RING` e `TOUCH_TARGET`.
- **Campo de texto:** a borda usa `white-a60`, o menor branco translúcido com 3:1 contra o cartão no pior ponto do fundo.
- **Tela fora do layout das abas** (como o login): chame `usePageTitle` para dar o título da página. Nas abas, o `AppLayout` já faz isso.
- **Controles vizinhos:** a área de 56 px é invisível e pode passar por cima do vizinho. Entre dois botões de 36 px, deixe 20 px de espaço; entre dois de 44 px, 12 px.
- **`Toggle` esperando resposta:** não há espaço para texto no botão. A linha que o contém mostra "Enviando" enquanto `pending`.
- **Movimento por JavaScript** (`element.animate`, `requestAnimationFrame`, rolagem suave): a regra do CSS não alcança. O código precisa consultar `prefers-reduced-motion`, como faz o `ToastViewport`.
- **Controle desabilitado:** fica com opacidade de 40% e está fora da regra de contraste (exceção da própria WCAG). Se o motivo importa, escreva-o ao lado.

## Como testar

### Automático (`yarn test`)

| Teste | O que garante |
| --- | --- |
| `components/a11y.test.tsx` | Cada componente base, em cada estado, passa no axe e tem as classes de foco e de alvo de toque |
| `theme/contrast.test.ts` | Pares de texto e fundo dos tokens, no pior ponto do brilho de fundo |
| `theme/motion.test.ts` | A regra global de movimento reduzido existe e nenhum arquivo anima por JavaScript |

Ao criar um componente base, liste os estados dele em `test/component-states.tsx`; sem isso o typecheck falha. Numa tela, chame `expectNoA11yViolations(container)` em cada estado (carregando, vazio, erro e normal).

### No navegador

O axe roda no jsdom, que não desenha a página. Ele confere nomes, papéis e estrutura, mas **não pega**:

- **Contraste real.** Mesmo no navegador, o axe marca o contraste como "incompleto" (não como erro), porque o fundo é um degradê. Meça com o conta-gotas do DevTools, no ponto mais claro atrás do texto.
- **Tamanho real** do alvo e sobreposição entre vizinhos.
- **Foco** cortado por um `overflow: hidden` ou escondido atrás de outro elemento.
- **Movimento** rodando de verdade.

Roteiro, com `yarn dev` e a janela em 1280x800:

1. Percorra a tela com Tab: a ordem faz sentido e o contorno aparece inteiro em cada controle.
2. Toque perto da borda de cada botão, até 28 px do centro: ele responde, e não o vizinho.
3. No DevTools, em Rendering, ative "Emulate CSS prefers-reduced-motion: reduce" e recarregue. Nada se move, e todo carregamento tem texto. No console, `document.getAnimations()` devolve uma lista vazia.
4. Repita nos estados da tela. No Início, use `/?estado=carregando` e os outros de [`components.md`](design/components.md).

## Pendências conhecidas

Nenhuma no momento.

### Resolvidas

Encontradas na auditoria de 2026-12-22, cujo registro abaixo continua como foi medido:

- **Borda do campo de senha** ([#149](https://github.com/moraesrayanne/home-dash/issues/149)): passou de `white-a28` para `white-a60`. Falta a validação visual da mantenedora.
- **Carregamento do Início** ([#150](https://github.com/moraesrayanne/home-dash/issues/150)): com movimento reduzido, cada cartão mostra "Carregando" no lugar do contador.
- **Tela "Sem conexão com o servidor"** ([#151](https://github.com/moraesrayanne/home-dash/issues/151)): tem `h1` e é anunciada. "Abrindo o painel" também ganhou `h1`.
- **Título da página** ([#152](https://github.com/moraesrayanne/home-dash/issues/152)): um por tela, como "Agenda · Central Inteligente".
- **Degradê do hero** (E6-04): o início passou de `rgb(63 127 240 / 0.92)` para `rgb(58 117 221 / 0.92)`, e o texto branco foi de 4:1 para 4,5:1 ou mais. Falta a validação visual da mantenedora.

## Auditorias

### 2026-12-22 (E6-04): contraste do cartão Seu dia

Medido por pixel em 1280x800, nas prévias `dia-muitos` e `dia-sobrepostos`, contra o ponto mais claro do fundo em volta: texto branco no destaque, 4,6:1; texto secundário na lista, 5,0:1; barras de cor, de 4,3:1 a 7,1:1. As cores do Google Agenda são conferidas em `contrast.test.ts`.

### 2026-12-22 (E5-03): Configurações

Conferido no Chrome em 1280x800 e 1534x730, com o servidor simulado. O percurso com Tab segue a ordem da tela, todos os alvos respondem a 27 px do centro e nada invade o vizinho. O contraste foi **calculado** pelos tokens, no ponto mais claro atrás de cada texto, não medido por pixel: o menor é o texto secundário nos blocos, 4,6:1. O axe passa nas três seções (jsdom). Falta um leitor de tela de verdade e o tablet.

### 2026-12-22 (E8-02): contraste do cartão Clima

Medido por pixel em 1280x800, em sete variações, no ponto mais claro atrás de cada texto. O menor valor é o crédito "Dados: Open-Meteo.com" sobre o brilho do canto: 4,9:1 no calor e 5,7:1 no sol. Os outros textos ficam em 6,5:1 ou mais. Chuva e noite com chuva têm fundo mais escuro, e a neve usa o da neblina.

### 2026-12-22 (E16-01)

- **Commit auditado:** `131ce49`. O Início e as abas foram conferidos de novo com a correção do `h1`, feita no PR desta auditoria.
- **Ferramentas:** axe-core 4.14.1 e Lighthouse 13.9.1 (só a categoria de acessibilidade), no Chrome para Windows, em 1280x800.
- **Ambiente:** servidor com o simulador, banco temporário e conta de teste. Os estados de `/?estado=...` rodaram no servidor de desenvolvimento; login e abas, também no build de produção.
- **Medidas:** cada tela com e sem movimento reduzido. O contraste foi medido por pixel: a cor do texto ou do ícone contra o ponto mais desfavorável do fundo já desenhado atrás dele. O alvo foi testado a 27 px do centro, nos quatro lados.

> [!IMPORTANT]
> Agenda, Casa, PC e Fotos ainda são **telas provisórias** ("Em construção"). O resultado delas vale só para o cabeçalho, a barra de abas e o aviso provisório. Cada uma será auditada de novo quando a tela real entrar, assim como os cartões do Início quando receberem conteúdo.

**Resultado:** nenhuma violação grave ou crítica do axe em nenhuma tela. A única apontada foi `page-has-heading-one` (moderada).

| Tela | axe | Lighthouse | Menor contraste: texto / ícone | Resultado |
| --- | --- | --- | --- | --- |
| Login: normal e senha visível | 0 | 100 (normal) | 5,54 / 12,19 | Borda do campo a corrigir ([#149](https://github.com/moraesrayanne/home-dash/issues/149)) |
| Login: campo vazio, senha errada, bloqueado, sem servidor | 0 | não rodado | 5,65 / 5,16 | Passa, menos a borda quando não está vermelha ([#149](https://github.com/moraesrayanne/home-dash/issues/149)) |
| Login: enviando | 0 | não rodado | 5,54 / 12,19 | Passa, menos a borda ([#149](https://github.com/moraesrayanne/home-dash/issues/149)) |
| Abrindo o painel | 1 moderada (`h1`) | não rodado | 8,84 / sem ícone | Sem `h1` ([#151](https://github.com/moraesrayanne/home-dash/issues/151)) |
| Sem conexão com o servidor | 1 moderada (`h1`) | não rodado | 7,00 / 4,89 | Sem `h1` e sem anúncio ([#151](https://github.com/moraesrayanne/home-dash/issues/151)) |
| Início: ao vivo, sem dados ainda | 1 moderada (`h1`), 0 após a correção | 100 | 7,97 / 5,67 | Falta texto com movimento reduzido ([#150](https://github.com/moraesrayanne/home-dash/issues/150)) |
| Início: `carregando` | 1 moderada (`h1`), 0 após a correção | 100 | 7,97 / 5,67 | Falta texto com movimento reduzido ([#150](https://github.com/moraesrayanne/home-dash/issues/150)) |
| Início: `sem-internet` | 1 moderada (`h1`), 0 após a correção | 100 | 5,41 / 4,14 | Passa |
| Início: WebSocket caído (com o chip no cabeçalho) | 1 moderada (`h1`), 0 após a correção | não rodado | 5,41 / 4,14 | Passa |
| Início: `dia-livre` | 1 moderada (`h1`), 0 após a correção | 100 | 6,55 / 4,11 | Passa |
| Início: `dia-cheio` | 1 moderada (`h1`), 0 após a correção | 100 | 5,51 / 5,67 | Passa; conteúdo provisório |
| Início: `noite` | 1 moderada (`h1`), 0 após a correção | 100 | 5,51 / 5,67 | Passa; conteúdo provisório |
| Início: `um-com-erro` | 1 moderada (`h1`), 0 após a correção | 100 | 5,51 / 4,95 | Passa; conteúdo provisório |
| Agenda (provisória) | 0 | 100 | 5,22 / 8,21 | Passa; reauditar |
| Casa (provisória) | 0 | 100 | 5,22 / 7,93 | Passa; reauditar |
| PC (provisória) | 0 | 100 | 5,22 / 7,56 | Passa; reauditar |
| Fotos (provisória) | 0 | 100 | 5,22 / 7,40 | Passa; reauditar |

O que vale para todas as telas:

- **Teclado:** todo controle habilitado recebe foco com Tab, na ordem da tela. Enter troca de aba e envia o login; depois de um erro, o foco fica no campo de senha.
- **Foco visível:** contorno de 2 px inteiro em todos os controles, sem corte. O menor contraste do contorno foi 6,1:1.
- **Alvo de toque:** todos com 56 px ou mais e sem vizinho por cima.
- **Ícone mais texto:** avisos, estados vazios, chip de conexão e abas têm os dois. A aba ativa também muda o preenchimento e o peso do texto.
- **Movimento reduzido:** nenhuma animação rodando em nenhum estado.
- **Título da página:** igual em todas ([#152](https://github.com/moraesrayanne/home-dash/issues/152)).

Dois comportamentos esperados, para não confundir numa próxima auditoria:

- **Dois `h1` nas abas provisórias:** o cabeçalho é o mesmo em todas as telas, então a saudação (`h1` desde esta auditoria) aparece junto do `h1` da tela provisória. O axe não reprova. As telas reais devem definir qual dos dois fica.
- **Aba "Início" sem destaque em `/?estado=...`:** o parâmetro, que só existe em desenvolvimento, faz o roteador não reconhecer a rota exata. Em `/` o destaque e o `aria-current` aparecem.

**Não foi possível conferir:**

- O **tablet real**: toque com o dedo, brilho da tela e teclado virtual do Fully Kiosk.
- Um **leitor de tela de verdade** (TalkBack ou NVDA). Regiões vivas foram conferidas só na estrutura. No login, o aviso de erro fica numa região viva dentro de outra e pode ser lido duas vezes.
- Os **avisos por cima da tela** (`notice`): nenhum apareceu nas telas auditadas; estão cobertos só pelos testes de componente.
- O botão **"Tentar de novo"** dos cartões: ainda não é ligado a nenhum cartão, então não aparece na tela.
- **Bloqueio por tentativas, envio em andamento e falhas de rede:** as respostas do servidor foram simuladas no navegador.
