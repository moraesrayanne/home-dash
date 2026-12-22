# ADR-0002: Biblioteca de acesso ao SQLite

**Status:** Aceito
**Data:** 2026-12-22
**Decisores:** Mantenedora do projeto
**Tarefa:** E0-12 (spike), issue #29

## Contexto

A [arquitetura](../architecture.md) fixa o SQLite como banco (uma usuária, uma VPS, nada a administrar). Falta escolher **como o `server` fala com ele**. Os critérios da tarefa:

- funcionar na imagem `node:<lts>-slim` do Docker (E0-10) **sem compilar toolchain pesada** (sem `python`, `make`, `g++` na imagem);
- ligar o modo **WAL**;
- **tipos fortes** de ponta a ponta (tabela, consulta e resultado);
- **migrações versionadas**, rodando na inicialização do servidor;
- tamanho da imagem e esforço de manutenção.

O ambiente do projeto: Node `>=26` (campo `engines` do `package.json`), imagem base `node:26-slim` (Debian, glibc), Yarn 4, TypeScript estrito, uma única usuária e um volume `/data` para o banco.

## Como o spike foi feito

Protótipo descartado, fora do repositório, com uma tabela `settings(key, value)`, uma migração aplicada na inicialização, `PRAGMA journal_mode=WAL` e uma inserção e uma leitura tipadas.

| Opção | Versões testadas | Resultado no protótipo |
| --- | --- | --- |
| A. Drizzle + `better-sqlite3` | `drizzle-orm` 0.45.4 (estável), `better-sqlite3` 13.2.0 | Funcionou: migração pelo `migrate()` do Drizzle, WAL ativo, consulta tipada |
| B. Drizzle + `node:sqlite` | `drizzle-orm` 0.45.4 e `1.0.0-rc.6` | Na versão estável **não existe driver** para `node:sqlite` (só dá para usar o `sqlite-proxy`, escrito à mão: funcionou, mas é código nosso para manter). O driver oficial `drizzle-orm/node-sqlite` só existe na linha 1.0, ainda em release candidate, e exige o formato novo de pasta de migrações |
| C. Kysely + `better-sqlite3` | `kysely` 0.29.10 | Funcionou: `Migrator` (em `kysely/migration`) aplicou a migração, WAL ativo, consulta tipada |

Medidas e achados que importam:

- **`better-sqlite3` 13 já traz binários prontos dentro do pacote npm** (`prebuilds/`: `linux-x64`, `linux-arm64`, as variantes `musl` e as de macOS e Windows). Não há `postinstall` nem download na instalação, então `yarn install` na imagem `slim` não precisa de compilador. O binário `linux-x64` pede no máximo `GLIBC_2.34` e `GLIBCXX_3.4.29`; a imagem Debian da base tem glibc mais nova que isso. Cada binário tem cerca de 2,3 MB.
- O pacote `better-sqlite3` inteiro pesa cerca de 27 MB em disco, mas a maior parte é código-fonte do SQLite (`deps/`, `src/`) e os binários de outras plataformas. No runtime só o `linux-x64.node` é lido.
- `drizzle-orm` ocupa cerca de 16 MB e `kysely` cerca de 3 MB em `node_modules` (bundle do servidor mantém pacotes de terceiros externos, como o Dockerfile já faz).
- `node:sqlite` está na documentação do Node como **Stable** (nível 2) e vem dentro do binário do Node: zero dependência nativa e zero MB extra. Na máquina de teste (Node 24.14) ainda emitia aviso de "experimental"; o projeto usa Node 26.
- Ambos os caminhos do SQLite (`better-sqlite3` e `node:sqlite`) são síncronos; para uma usuária só, isso não é problema.

### O que não foi medido

- **Não havia Docker na máquina do spike.** Não construí a imagem `slim`: o tamanho final da imagem e a instalação dentro dela **não foram medidos**. O argumento da imagem se apoia no conteúdo do pacote (binários prontos, versão de glibc exigida) e deve ser confirmado de verdade na primeira tarefa que usar o banco (a que criar o primeiro módulo de dados), com `docker compose build` e o `/api/health` abrindo o banco.
- O protótipo rodou em Node 24.14 no Windows, não no Node 26 da imagem; a API usada é a mesma.
- O `node-sqlite` do Drizzle 1.0 rc foi só verificado por existir e carregar; não conferi uma migração completa nele (meu teste usou o formato antigo de migrações e falhou por isso, não por defeito do driver).
- Desempenho (não é gargalo aqui: poucas gravações por segundo).

## Decisão

Usar **Drizzle ORM (linha estável 0.45) com `better-sqlite3`**, com `drizzle-kit` para gerar as migrações.

Regras de uso:

- O acesso ao banco fica **só na camada de dados do `server`**; rotas e módulos de integração recebem repositórios, nunca o cliente (reforça as fronteiras de camada do ESLint).
- O esquema das tabelas fica em TypeScript (fonte única dos tipos). As migrações são arquivos SQL gerados por `drizzle-kit generate`, **versionados no Git** e aplicados por `migrate()` na inicialização, antes de abrir a porta.
- Ao abrir o banco: `journal_mode=WAL`, `synchronous=NORMAL`, `foreign_keys=ON`, `busy_timeout` curto.
- O [ADR-0001](0001-branches-and-releases.md) exige que o servidor **recuse subir** com um banco que tem uma migração que ele não conhece. O `migrate()` do Drizzle não faz isso sozinho: o servidor compara as migrações já aplicadas (tabela de controle do Drizzle) com as do pacote e aborta se houver alguma desconhecida. É um trecho pequeno, a ser feito junto com a primeira migração.
- As tabelas e tipos compartilhados com o `web` e o `agent` continuam em `packages/shared` como esquemas próprios (por exemplo Zod); o esquema do Drizzle **não** vai para o `shared`, para o frontend não depender do banco.

## Por que não as outras

### B. Drizzle + `node:sqlite` (adiável)

É a opção mais enxuta no fim: sem dependência nativa. Mas hoje o driver oficial só existe no Drizzle 1.0 em release candidate, com o formato de migrações mudando. Adotá-la agora significaria apostar em uma versão pré-estável (ou manter um adaptador `sqlite-proxy` nosso) para economizar poucos MB. **Como o Drizzle fica entre o código e o driver, trocar `better-sqlite3` por `node:sqlite` depois é uma troca localizada** (a linha do `drizzle(...)` e a importação do migrador), sem mexer em tabelas nem consultas. Reabrir a decisão quando o Drizzle 1.0 sair da fase de release candidate.

### C. Kysely

É ótimo em consultas tipadas, mas **não gera o esquema nem as migrações**: as migrações são funções escritas à mão e os tipos das tabelas também (ou um gerador à parte). Para um banco que vai ganhar tabelas ao longo de 17 épicos, isso é mais trabalho manual e mais chance de o tipo divergir do banco. A migração de dados do tipo "só acrescenta" fica em nossas mãos. Fica como plano B se o Drizzle der problema.

## Consequências

- Uma dependência nativa (`better-sqlite3`) na imagem. Mitigação: binários prontos para glibc e musl, sem compilador. Se uma versão futura deixar de trazê-los, o `yarn install` cairia em compilar e a imagem precisaria de toolchain; o CI de build da imagem (E0-10) pega isso.
- Drizzle 0.45 e `better-sqlite3` evoluem rápido: fixar as versões no `yarn.lock` e atualizar por PR com o CI verde. O `better-sqlite3` pede Node `>=22`, compatível com o `>=26` do projeto.
- Migrações só acrescentam dentro de uma release (regra do ADR-0001). O `drizzle-kit` não é dependência do runtime: só `devDependency`, usado para gerar SQL.
- O protótipo foi descartado; este ADR é o único resultado do spike. Nenhum código de produção nem dependência entrou no repositório.

## Pontos em aberto

- [x] Confirmar com `docker compose build` o tamanho da imagem e que o `better-sqlite3` carrega na `node:26-slim`. Feito no CI em 2026-12-22 (job `docker`): o banco abre e migra dentro do contêiner, sem compilador na imagem, que ocupa 501 MB em disco (116 MB compactada).
- [ ] Reavaliar `node:sqlite` quando o Drizzle 1.0 ficar estável.
