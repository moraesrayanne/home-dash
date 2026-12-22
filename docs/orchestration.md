# Orquestração: como a sessão orquestradora trabalha

Uma sessão do Claude Code (a **orquestradora**) lê o Project, escolhe o que pode começar e abre **uma sessão por issue**. Ela não escreve código de funcionalidade: coordena, confere e informa a mantenedora.

## Papéis

| Papel | Faz | Não faz |
| --- | --- | --- |
| Orquestradora | Lê o Project e as issues, abre sessões, confere o resultado (PR, CI, critérios de aceite), move cartões, relata à mantenedora | Escrever código das tarefas, mergear PR sem a mantenedora, mexer na VPS |
| Sessão de tarefa | Faz **uma** issue: branch, código, testes, PR para a `develop` | Pegar outra issue, mudar escopo, tocar em arquivos de outra tarefa em andamento |
| Mantenedora | Aprova decisões em aberto, dá o "sim" para a VPS, revisa e mergeia | |

## Ciclo da orquestradora

1. **Ler o estado:** `gh issue list`, o Project (coluna **Pronto para começar** e **Em andamento**) e as PRs abertas.
2. **Escolher** as issues da coluna *Pronto para começar* cujo "Depende de" já está na `develop`, respeitando:
   - no máximo **3 sessões de código ao mesmo tempo**;
   - nunca duas sessões que mexam nos mesmos arquivos (ver "Conflitos" abaixo);
   - `needs:maintainer` e `layer:ops` **não** viram sessão automática: pergunte à mantenedora.
3. **Abrir uma sessão por issue** (`start_session`, contexto "fresh", worktree própria, branch `feat/<slug>` ou do tipo certo) com o prompt de tarefa abaixo. Mover o cartão para **Em andamento**.
4. **Acompanhar:** quando a sessão terminar, conferir o PR contra os critérios de aceite da issue, o CI (`ci-ok`) e o escopo. Mover para **Em revisão (PR)**.
5. **Depois do merge** (feito pela mantenedora): mover para **Na develop**, conferir se novas issues ficaram prontas e voltar ao passo 1.
6. **Relatar** à mantenedora em poucas linhas: o que terminou, o que está em andamento, o que depende dela.

## Prompt-padrão de uma sessão de tarefa

```text
Você vai fazer a issue #<n> do repositório moraesrayanne/home-dash: "<título>".

1. Leia CLAUDE.md, CONTRIBUTING.md e a issue inteira (gh issue view <n>), incluindo as de que ela depende.
2. Leia docs/architecture.md, docs/folder-structure.md e, se for tela, docs/design/README.md.
3. Crie a branch a partir da develop atualizada (feat/<slug>). Faça só o escopo da issue ("Inclui"); o que está em "Não inclui" é de outra tarefa.
4. Escreva os testes pedidos. Rode yarn lint, yarn typecheck, yarn test e yarn build.
5. Abra o PR para a develop: título em Conventional Commits em inglês, corpo em português usando o modelo, com "Closes #<n>". Não mergeie.
6. Responda com o link do PR, o que foi feito, decisões tomadas e qualquer dúvida em aberto.
Nunca coloque segredo, IP, hostname ou dado pessoal real no Git. Não mexa na VPS.
```

## Conflitos entre sessões

- Cada tarefa lista na issue as pastas que toca. Duas sessões só rodam juntas se não compartilham `package.json`, `packages/shared/src/index.ts` (contratos) ou o mesmo módulo.
- Contratos (`shared`) vêm antes: a tarefa do contrato entra na `develop` antes de abrir as do servidor e da tela que o usam.
- Se uma sessão precisar de algo de outra tarefa que ainda não está na `develop`, ela **para** e avisa a orquestradora em vez de copiar código.

## Ordem sugerida do começo

1. **E0** em sequência curta (E0-01 → E0-02 → E0-03), depois E0-04, E0-05, E0-10 e E0-11 em paralelo, depois E0-06, E0-07 e E0-08.
2. Em paralelo, a mantenedora faz os passos que só ela faz (`needs:maintainer`): E6-01 (Google Cloud), E11-02 (Tuya), E9-01, E12-01 (quando o ar chegar), E13-01.
3. **E1** e **E2** em paralelo assim que o E0-03 estiver na `develop`; depois **E3**.
4. A F1 (MVP) começa quando E1, E2 e E3 estiverem na `develop`.

## Quando parar e perguntar

Decisão em aberto na issue, mudança de escopo, qualquer ação na VPS, conta ou segredo, divergência entre design e especificação, CI vermelho que a sessão não consegue resolver.
