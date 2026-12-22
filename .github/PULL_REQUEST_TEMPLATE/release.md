<!--
PR de release: develop para main, com merge commit (ADR-0001).
Título: "chore: release vX.Y.Z". Para usar este modelo, abra o PR com ?template=release.md no fim do link.
-->

## Release vX.Y.Z

| | |
| --- | --- |
| Versão anterior em produção | vX.Y.Z |

## O que entra

**Novidades**

- feat: ... (#)

**Correções**

- fix: ... (#)

**Outros**

- docs / chore / ci / refactor: ... (#)

## Validação

- [ ] CI verde na develop
- [ ] Testado localmente com os provedores falsos
- [ ] Rodou no tablet real por pelo menos um dia (E16-02)
- [ ] Cópia do banco (`sqlite3 .backup`) feita antes de publicar

## Riscos

| Área                                 | Impacto |
| ------------------------------------ | ------- |
| Migrações do banco (só acrescentam?) |         |
| Escopos OAuth ou credenciais novas   |         |
| Ação manual na VPS                   |         |

## Plano de volta

> [!IMPORTANT]
> Se algo der errado em produção, volte primeiro e investigue depois. Passo a passo em `docs/runbook/release.md`.

1. Publicar a tag anterior.
2. Se a nova versão aplicou uma migração, restaurar a cópia do banco.

## Depois do merge

- [ ] Tag `vX.Y.Z` na main e GitHub Release com as notas
- [ ] No Project, mover os itens de "Na develop" para "Lançado"
- [ ] Publicação na VPS a partir da tag (com o "sim" da mantenedora)
- [ ] Conferência rápida no tablet: Início, Agenda, Casa
