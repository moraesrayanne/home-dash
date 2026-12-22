# Release: da `develop` à tag

Como transformar o que está na `develop` numa versão. A decisão está no [ADR-0001](../adr/0001-branches-and-releases.md); colocar no ar é outro passo, em [`deploy.md`](deploy.md).

> [!NOTE]
> Nenhuma release foi feita ainda neste repositório. Os comandos usam o `gh`, no computador da mantenedora.

## Duas formas de marcar uma versão

> [!NOTE]
> A tag candidata é uma **proposta**, à espera do ok da mantenedora: o ADR-0001 só fala da tag final. É o mesmo costume do `district-zero`.

| Tipo | Exemplo | De onde sai | Quando |
| --- | --- | --- | --- |
| Candidata | `v0.1.0-rc.1` | commit da `develop` com CI verde | Para rodar no tablet antes da release |
| Final | `v0.1.0` | `main`, depois do PR de release | Depois de um dia bom no tablet |

A VPS só roda tags. A candidata resolve o "um dia no tablet antes da release" do ADR sem publicar uma branch solta.

**Número da versão:** começa em `0.1.0`. Correção aumenta o último número (`0.1.1`); novidade, o do meio (`0.2.0`). A `1.0.0` fecha o MVP.

## 1. Candidata

1. Confira o CI do último commit da `develop`, inclusive o job `docker`:

   ```powershell
   gh run list --branch develop --limit 3
   ```

2. Crie a pré-release, que já cria a tag:

   ```powershell
   gh release create v0.1.0-rc.1 --target develop --prerelease --generate-notes --title "v0.1.0-rc.1"
   ```

3. Publique na VPS com [`deploy.md`](deploy.md) e use por um dia. Um defeito é corrigido por PR na `develop`, e nasce a `-rc.2`.

## 2. PR de release

1. Abra o PR da `develop` para a `main`:

   ```powershell
   gh pr create --base main --head develop --title "chore: release v0.1.0" --body-file .github/PULL_REQUEST_TEMPLATE/release.md --web
   ```

2. Preencha o modelo: o que entra, a validação e, em riscos, **se há migração do banco**. Para saber, compare com a versão anterior:

   ```powershell
   git diff --stat <tag-anterior>..develop -- apps/server/drizzle
   ```

   Se aparecer um arquivo `.sql` novo, há migração: voltar atrás exigirá a cópia do banco.
3. Espere o CI. Em PR para a `main`, o job `docker` roda sempre que há código.
4. Faça o merge com **merge commit**, nunca squash: assim a `main` e a `develop` não divergem.

## 3. Tag e notas

```powershell
gh release create v0.1.0 --target main --generate-notes --title "v0.1.0"
```

Revise as notas: nada de domínio, IP ou dado pessoal. Depois, no Project, mova os itens de "Na develop" para "Lançado".

## 4. Publicar

Siga [`deploy.md`, seção 9](deploy.md#9-atualizar-para-uma-versão-nova): cópia do banco, `git checkout` da tag, build, subir e conferir.

## 5. Voltar atrás

O passo a passo está em [`deploy.md`, seção 10](deploy.md#10-voltar-atrás). O que decide o caminho:

- **Sem migração na versão nova:** basta voltar para a tag anterior.
- **Com migração:** a versão anterior **se recusa a subir** com o banco novo, de propósito, para não estragá-lo. Restaure a cópia feita antes de atualizar.

Uma tag publicada não é apagada nem movida. A correção sai numa versão nova.

## Correção urgente

Se a `develop` já tem coisas que não podem ir ao ar: crie `hotfix/...` a partir da `main`, abra PR para a `main`, marque a tag e, em seguida, leve a `main` de volta à `develop` por PR.
