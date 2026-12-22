<!--
Título do PR: Conventional Commits, em inglês (ex.: "feat: add calendar provider").
Ele vira o commit na develop (squash). Apague as linhas que não se aplicam.
-->

## Resumo

<!-- Em 1 a 3 frases: o que este PR entrega. -->

Closes #

## Contexto

| Referência        | Link                             |
| ----------------- | -------------------------------- |
| Issue / épico     | #                                |
| PRD               | <!-- ex.: RF-10 -->              |
| ADR / arquitetura | <!-- ex.: architecture.md -->    |
| Design            | <!-- ex.: Inicio_Seu_normal --> |

## O que mudou

- **shared:**
- **server:**
- **web:**
- **agent:**
- **infra / CI:**
- **docs:**

## Decisões

<!-- Escolhas feitas, alternativas descartadas e o motivo. Se uma decisão muda o PRD, a arquitetura ou um ADR, atualize o documento neste mesmo PR. -->

## Telas

<!-- Para mudanças de interface: captura em 1280x800 e nos estados de carregando, vazio e erro. -->

## Como testar

1.
2.

**Testes automatizados**

- [ ] Unidade
- [ ] Integração
- [ ] Componente

## Riscos e impacto

<!-- Responda "não" quando não se aplicar; não apague a linha. -->

| Área                                                                    | Impacto |
| ----------------------------------------------------------------------- | ------- |
| Banco: tem migração? Só acrescenta?                                     |         |
| Segurança: mexe em login, sessões, tokens, segredos ou dados pessoais?  |         |
| Contratos: muda um esquema de `packages/shared`?                        |         |
| Integração externa: muda escopo OAuth, cota ou custo?                   |         |
| VPS: exige alguma ação na VPS? Qual, e quem dá o "sim"?                 |         |

> [!WARNING]
> Ação na VPS só acontece com um "sim" explícito da mantenedora.

## Checklist

- [ ] Título em Conventional Commits, em inglês
- [ ] Issue ligada e critérios de aceite dela atendidos
- [ ] Testes novos ou atualizados; o CI passou
- [ ] Interface em pt-BR; código, comentários e commits em inglês
- [ ] Acessibilidade: teclado, foco visível, contraste AA, alvo de 56 px, ícone + texto em todo estado
- [ ] Documentação atualizada quando uma decisão mudou
- [ ] Nenhum segredo, token, IP, hostname, dado pessoal real (agenda, fotos) ou resposta real de API

## Para quem revisa

<!-- Onde olhar com mais atenção, dúvidas abertas e o que ficou para depois (com link da issue). -->
