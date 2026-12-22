# Tema no código (E2-01)

Como os tokens de [`tokens.md`](tokens.md) chegam ao código do `apps/web`.

## Onde fica

| Arquivo | Papel |
| --- | --- |
| `apps/web/src/theme/theme.css` | Fonte da verdade: bloco `@theme` do Tailwind v4 com cores, tipografia, raios, sombras e animações; variáveis do fundo da tela e do vidro |
| `apps/web/src/theme/fonts.css` | Geist e Geist Mono empacotadas pelo build (pacotes `@fontsource-variable`), sem CDN |
| `apps/web/src/theme/tokens.ts` | Os mesmos tokens como objeto TypeScript, para uso fora do CSS |
| `apps/web/src/theme/tokens.test.ts` | Falha se `tokens.ts` e `theme.css` divergirem |

## Como usar

- Só existem os tokens do design: a paleta, os raios e as sombras padrão do Tailwind foram removidos. Escrever `bg-blue-500` não gera nada.
- Espaçamento: 1 unidade = 1 px (`p-22` é 22 px). Use só a escala do design: 2, 4, 6, 7, 8, 10, 12, 14, 16, 18, 20, 22, 28, 32.
- Cores: `text-text-secondary`, `bg-accent`, `border-white-a12`. Tipografia: `text-title-card` já traz tamanho, altura de linha, espaçamento e peso.
- Utilitários prontos: `bg-screen` (fundo da tela), `bg-glass` (cartão de vidro), `bg-hero`, `bg-skeleton`, `scroll-fade`.
- Trocar um valor em `theme.css` muda todo o painel, porque os utilitários apontam para as variáveis.

## Decisões

- **Temas:** Azul (o do `@theme`), Floresta e Noite; veja a seção abaixo. O design define só o modo escuro (`color-scheme: dark`); não há modo claro.
- **Alvos de toque:** o desenho mantém 36 a 52 px, mas o CONTRIBUTING exige 56 px. O token `--touch-target: 56px` existe para os componentes (E2-04) ampliarem a área clicável (por exemplo com padding ou pseudo-elemento) sem mudar o desenho.
- **Movimento reduzido:** com `prefers-reduced-motion: reduce`, animações e transições são encerradas. O componente de spinner deve ter um estado estático legível (o arco parado).
- **Estilos tipográficos:** são 29, não 31: `body-on-card` e `caption-time` só diferem de `body` e `caption` pela cor e por números tabulares (`tabular-nums`).

## Temas (E5-04)

O design system só tem tokens do Azul. As cores de Floresta e Noite vêm das miniaturas do [AzulConfig](azul/AzulConfig.dc.html) (fundo, destaque e cor de ação); as demais foram derivadas delas, **a validar com a mantenedora**.

| O que | Onde |
| --- | --- |
| Cores que cada tema muda | `theme.css`, em `:root[data-theme='...']`, e `themes` em `tokens.ts` (um teste compara os dois) |
| Escolha e modo automático | configurações do servidor, `appearance.theme` e `appearance.autoNight`: valem para todos os aparelhos |
| Horário da noite (22:00 às 06:30, São Paulo) | `active-theme.ts` |
| Aplicar na página | `ThemeSync.tsx`; `public/theme.js` repete o último tema antes da primeira pintura, para não piscar o Azul |

- **Para ajustar uma cor**, mude `theme.css` e `tokens.ts`: `contrast.test.ts` mede os três temas.
- **Destaque do Seu dia:** claro em Floresta e Noite, por isso o texto dele tem token próprio (`text-on-hero`), escuro nesses dois. O mesmo para o que fica sobre a cor de ação cheia (`text-on-accent-solid`).
- **Clima:** o cartão mantém o azul do céu nos três. A cor dele fala do tempo, não do tema.
- **Miniaturas:** a classe `theme-scope` com `themeVars(tema)` pinta um elemento com as cores de um tema que não está em uso.
- O brilho principal da Floresta tem opacidade .55, e não .85 como na miniatura, para o texto chegar a 4,5:1.

## Contraste

O `axe` não calcula contraste no jsdom, então `contrast.test.ts` mede a razão WCAG dos tokens de texto (4,5:1) sobre quatro fundos, todos sob o vidro dos cartões: a superfície base (`bg-bottom`) e o pico de cada brilho do fundo (`bg-glow-1`, `bg-glow-2` e `bg-glow-3`, compostos sobre `bg-bottom`). O pico de `bg-glow-1`, onde fica o cartão Seu dia, é o pior caso (cerca de `#2d5aa0` com o vidro).

> [!NOTE]
> Decisão da mantenedora em 2026-12-22 (opção B): clarear os textos e manter o brilho do fundo. Com os valores originais, `text-secondary`, `text-nav`, `text-accent`, `warn` e `info-icon` ficavam entre 2,8:1 e 3,7:1 no pico do brilho, e `text-chip` e `danger-text` em 4,4:1.

Valores ajustados em relação ao design original (a razão é a medida no pico de `bg-glow-1`):

| Token | Antes | Depois | Razão no pico |
| --- | --- | --- | --- |
| `text-secondary` | `#9FB0C8` | `#C8D4E6` | 4,5:1 |
| `text-nav` | `#A9BAD2` | `#D0DBEB` | 4,9:1 |
| `text-accent` | `#6AA7FF` | `#B9D5FF` | 4,6:1 |
| `warn` | `#F0B35F` | `#FAE2BE` | acima de 4,5:1; 4,6:1 sobre `warn-fill` |
| `warn-icon` | `#F5C47A` | `#FAD69F` | acima de 4,5:1 |
| `info-icon` | `#8DB8FF` | `#BCD5FF` | 4,6:1 |
| `text-chip` | `#BBD3F7` | `#D2E3FB` | 5,2:1 |
| `danger-text` | `#FFC0C0` | `#FFD6D6` | 5,1:1 |
| `danger-text-soft` | `#FFD0D0` | `#FFDCDC` | acima de 5,1:1 (mantém-se mais claro que `danger-text`) |
| `success-text` | `#A8F0CB` | `#CEF7E2` | acima de 4,5:1; 4,6:1 sobre `success-fill-16` |

> [!NOTE]
> Na E2-08 a medição passou a incluir o texto sobre os preenchimentos de estado (chip, alerta, botão), que clareiam o fundo. `warn` (que estava em `#F7CD8F`) e `success-text` ficavam em 3,9:1 e 4,0:1 no pico do brilho e foram clareados, pela mesma regra da opção B. O início do degradê do hero (`hero-from`) foi escurecido na E6-04.

Regras que ficam:

- Todos os tokens de texto, inclusive `info-icon` e `warn-icon`, são medidos em 4,5:1 (mais rígido que os 3:1 permitidos a ícones), porque o design os usa também junto de texto pequeno.
- Os blobs decorativos (`bg-blob-1` a `bg-blob-4`) são borrados (64 px) e se empilham sobre os brilhos; não são um fundo sobre o qual o design coloque texto e não são medidos. Se uma tela puser texto sobre um blob, clarear mais o texto ou reduzir o blob, e perguntar à mantenedora.
- `cat-health` (`#F0B35F`) é cor de categoria (ponto/marcador), não de texto, e não mudou.
