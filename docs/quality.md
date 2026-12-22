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
| Carregando | Sempre dito em texto; o spinner nunca é o único sinal | `label` do `Spinner`, `loadingLabel` do `PillButton`, `pendingLabel` do `Toggle` |
| Estado | Ícone mais texto; a cor nunca é o único sinal | `Chip`, `InlineAlert`, `EmptyState` |

Detalhes que valem para telas novas:

- **Controle novo:** use os componentes base. Se precisar de um `button` ou link próprio, aplique `FOCUS_RING` e `TOUCH_TARGET`.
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

- **Degradê do hero:** texto branco sobre o início do degradê (`hero-from`) fica perto de 4:1. O texto já é branco, então a saída é escurecer o fundo; `rgb(58 117 221 / 0.92)` chega a 4,5:1. É decisão de design da mantenedora, a tomar antes do cartão de evento. O `contrast.test.ts` registra a falha esperada.
- **Início sem `h1`:** o axe aponta `page-has-heading-one` (boa prática, gravidade moderada). A saudação do cabeçalho é um parágrafo. Fica para a E16-01.
