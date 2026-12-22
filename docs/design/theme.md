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

- **Temas:** só a direção Azul está tokenizada. Floresta e Noite (Configurações, Aparência) não têm tokens no design system e ficam para uma tarefa própria; o `theme.css` usa variáveis na raiz, então um tema futuro pode sobrescrevê-las sem mudar os componentes. O design define só o modo escuro (`color-scheme: dark`); não há modo claro.
- **Alvos de toque:** o desenho mantém 36 a 52 px, mas o CONTRIBUTING exige 56 px. O token `--touch-target: 56px` existe para os componentes (E2-04) ampliarem a área clicável (por exemplo com padding ou pseudo-elemento) sem mudar o desenho.
- **Movimento reduzido:** com `prefers-reduced-motion: reduce`, animações e transições são encerradas. O componente de spinner deve ter um estado estático legível (o arco parado).
- **Estilos tipográficos:** são 29, não 31: `body-on-card` e `caption-time` só diferem de `body` e `caption` pela cor e por números tabulares (`tabular-nums`).

## Contraste

O `axe` não calcula contraste no jsdom, então `contrast.test.ts` mede a razão WCAG dos tokens de texto sobre a superfície base (fundo `bg-bottom` com vidro). Todos passam de 4,5:1 ali.

> [!WARNING]
> Nos picos dos brilhos do fundo (por exemplo o centro de `bg-glow-1`, onde fica o cartão Seu dia) o fundo é mais claro e `text-secondary`, `text-nav`, `text-accent`, `warn` e `info-icon` caem para cerca de 3:1 a 3,7:1; `text-chip` e `danger-text` ficam em 4,4:1. É um limite do desenho, não do código; decisão em aberto com a mantenedora.
