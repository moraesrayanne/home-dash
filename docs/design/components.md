# Componentes base no código (E2-04)

Os primitivos do [DS_06](design-system/DS_06_Componentes.dc.html) em `apps/web/src/components/`. Importe sempre de `components/index.js`. Cartões de conteúdo e telas ficam nas tarefas do E5 em diante.

| Componente | Papel | Estados cobertos |
| --- | --- | --- |
| `GlassCard` | Cartão de vidro (raio 28, padding 22, sem sombra) | normal; `busy` (carregando: `aria-busy` e aviso "Carregando") |
| `PillButton` | Botão de pílula, `secondary` ou `primary`, com ícone opcional | normal, hover, pressionado, foco, `disabled`, `loading` (spinner no lugar do ícone, o texto fica) |
| `IconButton` | Botão redondo só com ícone; `label` obrigatório | normal, hover, pressionado, foco, `disabled`; `pressed` com `tone="star"` para favorito |
| `Toggle` | Interruptor (`role="switch"`), `lg` 56x32 e `sm` 46x26 | ligado, desligado, `pending` (spinner no botão), `disabled` |
| `Slider` | Controle de brilho (input range nativo) | normal, foco, `disabled`; `valueText` para leitor de tela |
| `Chip` | Etiqueta de status: `neutral`, `danger`, `warn`, `success` | ponto ou ícone mais texto |
| `Icon` | Ícones do desenho (`plus`, `check`, `alert`, `wifi-off`, `star`, `calendar`, `refresh`, `inbox`) | `filled` para a estrela de favorito |
| `Skeleton`, `Spinner` | Carregando | animados; parados com movimento reduzido |
| `EmptyState` | Estado vazio: círculo com ícone, título, descrição e ação | vazio |
| `InlineAlert` | Banner discreto de falha de integração (`danger`) ou aviso (`warn`); fica dentro do cartão | erro |
| `BigNumber` | Numeral grande com a unidade sempre visível | com valor; sem leitura (traço, unidade mantida) |
| `Eyebrow` | Rótulo de seção em maiúsculas | normal e `hero` |

## Regras que valem para todos

- **Alvo de toque de 56 px** (`--touch-target`): o desenho continua com 36 a 52 px; um pseudo-elemento invisível amplia a área clicável (`TOUCH_TARGET` em `cx.ts`).
- **Foco visível**: contorno de 2 px na cor de acento, só no teclado (`focus-visible`).
- **Estados**: pressionado com opacidade .85 (sugestão do DS_12, que não desenhou hover, pressionado e foco); desabilitado com opacidade .4 (a mesma do design para "offline").
- **Ícone mais texto**: o ícone é decorativo (`aria-hidden`); o nome vem do texto ao lado ou de `label`. A cor nunca é o único sinal.
- **Movimento reduzido**: a regra global do `theme.css` para animações e transições; o spinner fica com o arco parado.
- **Sem biblioteca de componentes**: não há shadcn/ui nem Radix por ora. Os elementos são botões e inputs nativos, que já trazem teclado e leitor de tela, e o design é muito próprio. Se um componente futuro (diálogo, menu) precisar de comportamento complexo, aí se avalia o Radix.
