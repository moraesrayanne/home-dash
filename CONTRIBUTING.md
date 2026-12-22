# Como contribuir

Este documento explica o fluxo de trabalho. A decisão por trás dele está no [ADR-0001](docs/adr/0001-branches-and-releases.md); se algo aqui parecer contradizê-lo, vale o ADR. Antes de começar, leia o [PRD](docs/prd.md) e a [arquitetura](docs/architecture.md).

## Fluxo

```
feat/…  fix/…  docs/…  chore/…  test/…  refactor/…  ci/…
        │  PR (squash)
        ▼
     develop ─────────── integração e testes
        │  PR de release (merge commit)
        ▼
       main ──────────── só versões aprovadas; tag vX.Y.Z
```

- Todo trabalho, **inclusive documentação**, entra por **PR para a `develop`**.
- A `main` só recebe o **PR de release** vindo da `develop`.
- Nunca faça push direto na `main` nem na `develop`.

## Escolhendo uma tarefa

1. Abra o [backlog](docs/backlog.md) e as issues. Cada tarefa é uma issue (`type:task`) ligada a um épico (`type:epic`) como sub-issue.
2. Pegue uma que esteja na coluna **Pronto para começar** do Project: tudo o que ela "Depende de" já está na `develop`.
3. Leia a issue inteira: contexto, escopo ("Inclui" e "Não inclui"), abordagem, critérios de aceite e **Decisões em aberto** (cada uma traz uma recomendação; se tiver outra ideia, comente antes de começar).
4. Avise que vai trabalhar nela (comentário ou atribuição).

**Uma branch e um PR por tarefa.** Não misture tarefas num PR.

### Labels e colunas do Project

| Label | Significado |
| --- | --- |
| `type:task`, `type:epic`, `type:spike`, `type:bug` | O tipo da issue |
| `layer:shared`, `layer:server`, `layer:web`, `layer:agent` | A parte do código que a tarefa mexe |
| `layer:docs`, `layer:infra`, `layer:ops` | Documentação; repositório, CI e Docker; ação na VPS |
| `accessibility` | Barreira para acessibilidade; vale com qualquer `layer:*` |
| `needs:maintainer` | Depende de decisão, conta ou ação que só a mantenedora pode fazer |

Colunas do Project: **Backlog**, **Pronto para começar**, **Em andamento**, **Em revisão (PR)**, **Na develop**, **Lançado**.

## Branches e commits

- Crie a branch a partir da `develop` atualizada: `feat/calendar-provider`. Formato `tipo/descricao-curta`, em inglês.
- Tipos: `feat`, `fix`, `docs`, `chore`, `test`, `refactor`, `ci`.
- Commits em **Conventional Commits**, em inglês: `feat: add calendar provider`. No fim eles viram um único commit na `develop` (squash): o que importa é o título do PR.
- Hooks locais (lefthook, a partir da E0-06): lint, typecheck e testes no commit; commitlint na mensagem. **Não use `--no-verify`**.

## Antes de abrir o PR

```powershell
yarn lint
yarn typecheck
yarn test
yarn build
```

Se a mudança mexe na interface, confira no tablet (ou em 1280x800) nos estados de carregando, vazio e erro.

## Pull request

1. Abra o PR **para a `develop`**, com título em Conventional Commits, em inglês.
2. Preencha o [modelo de PR](.github/pull_request_template.md).
3. Ligue a issue com **`Closes #n`** (ou `Refs #n` se sobrar um passo que não é arquivo).
4. Se uma decisão muda o PRD, a arquitetura ou um ADR, atualize o documento no **mesmo PR**.
5. O CI (`pr-title`, `gitleaks`, `quality`, `docker`, `ci-ok`) precisa estar verde. O `docker`, que sobe a pilha de produção, só roda quando o PR mexe no que forma a imagem. O merge na `develop` é **squash**.

## Regras do projeto

- **Idioma:** interface, README, CONTRIBUTING, PRD, arquitetura, ADRs, backlog, issues e corpo dos PRs em português; código, comentários, branches, commits, título do PR e labels em inglês.
- **Sem emojis** em documentação, issues, PRs, commits e interface.
- **Segredos:** nunca no Git, em issues, PRs ou logs: tokens, senhas, chave de criptografia, IP ou hostname da VPS, dados reais de agenda, fotos ou respostas reais de API. Só `.env.example`, com valores de exemplo. Testes usam dados sintéticos.
- **Logs:** nunca passe ao logger o corpo de uma resposta de integração ou um objeto de configuração inteiro; registre identificadores e contagens. O logger (`apps/server/src/platform/logger`) oculta valores pelo **nome da chave** (`cookie`, `authorization`, `token`, `access_token`, `refresh_token`, `secret`, `password`, `encryptionKey`), mas não reconhece um segredo dentro de um texto livre: por isso o corpo de uma resposta de integração nunca é passado a ele. Requisições são registradas só com método, caminho e status.
- **Tarefas `layer:ops`** mexem na VPS e só acontecem com o **sim explícito** da mantenedora.
- **Acessibilidade:** teclado, foco visível, contraste 4,5:1, alvos de 56 px, ícone mais texto em todo estado e respeito ao movimento reduzido.
- **Fronteiras de arquitetura:** o ESLint barra importações que quebram as camadas ([estrutura de pastas](docs/folder-structure.md)).

## Dúvidas

Abra uma issue com o modelo mais próximo ou comente na issue da tarefa. Vulnerabilidades **não** vão em issue pública: use a [política de segurança](SECURITY.md).
