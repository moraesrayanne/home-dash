# Primeira publicação: roteiro

A ordem exata para o painel ir ao ar pela primeira vez. Os detalhes estão em [`deploy.md`](deploy.md) e [`tablet.md`](tablet.md).

**Quem faz o quê:** "Você" é a mantenedora. "Sessão" é a Claude numa sessão local com SSH, que só mexe na VPS depois do seu "sim".

> [!NOTE]
> Este roteiro ainda não foi executado na VPS. Se um passo não bater com o que aparece na tela, pare e anote.

## Antes do dia: suas decisões

- [ ] **Domínio.** Qual endereço usar. Recomendação: um subdomínio de um domínio que você já tenha.
- [ ] **Portas 80 e 443.** O painel do Zomboid (`district-zero`) usa as duas. Se ele estiver no ar, o painel precisa ficar atrás do Caddy dele (**modo B** do `deploy.md`), o que pede, **antes** do dia, uma versão do `district-zero` com o [PR 430](https://github.com/moraesrayanne/district-zero/pull/430). Recomendação: modo B.
- [ ] **Versão.** Recomendação: a candidata `v0.1.0-rc.1`, para o tablet rodar um dia antes da release final ([`release.md`](release.md)).
- [ ] **Horário.** Zomboid desligado ou vazio, com o grupo avisado, e longe das 03:00 (backup do jogo).
- [ ] **Google.** Pode ficar para depois. Sem ele, agenda e tarefas aparecem como "não configurado".
- [ ] **Licença do Fully Kiosk.** Dá para testar antes de comprar.

## No dia

| # | Quem | Passo | Onde |
| --- | --- | --- | --- |
| 1 | Você | Cria a tag da versão escolhida | [`release.md`](release.md) |
| 2 | Você | Cria o registro DNS e confere o firewall do provedor | `deploy.md`, seção 3 |
| 3 | Sessão | Olha a VPS, sem mudar nada: portas, memória, disco, contêineres | `deploy.md`, seções 1 e 2 |
| 4 | **Você** | **Lê os números e dá o "sim"**, ou para aqui | |
| 5 | Sessão | Baixa o código na tag e cria o `.env` | `deploy.md`, seções 4 e 5 |
| 6 | Você | Guarda a chave de criptografia no gerenciador de senhas | `deploy.md`, seção 5 |
| 7 | Sessão | Só no modo B: publica a versão nova do `district-zero`, com o `<dominio>` no `.env` dele | `deploy.md`, seção 1 |
| 8 | Sessão | Constrói e sobe o painel | `deploy.md`, seção 6 |
| 9 | Você | Cria a conta: digita a senha no próprio terminal, nunca no chat | `deploy.md`, seção 7 |
| 10 | As duas | Conferem o painel e o Zomboid | `deploy.md`, seção 7 |
| 11 | Você | Configura o tablet | [`tablet.md`](tablet.md) |
| 12 | Você | Quando quiser: conecta o Google, pelo computador | `deploy.md`, seção 8 |

No passo 6, abra o `.env` você mesma, por SSH. A chave não deve aparecer na conversa com a Claude.

## Riscos para o Zomboid

| Risco | Chance | Como evitar | Se acontecer |
| --- | --- | --- | --- |
| O build deixa o jogo lento ou sem memória | Média, se o jogo estiver ligado | Jogo desligado e 2 GB livres | Ctrl+C no build |
| O painel do Zomboid sai do ar por conflito de porta | Só se alguém parar o Caddy dele | Modo B; nunca parar o outro Caddy | Subir o Caddy dele de novo |
| Piscada no painel do Zomboid ao entrar na rede nova (modo B) | Certa, por segundos | Combinar o horário | Volta sozinho; o jogo não é afetado |
| Disco cheio | Baixa | 5 GB livres antes; logs limitados | `deploy.md`, seção 11 |
| Um comando apagar dados do jogo | Baixa | Nunca `down -v` nem `prune`; os projetos do Docker são separados | Backup do jogo |

Com o painel no ar, o Docker o limita a 1,5 processador e 640 MB.

## Quando parar

Pare e volte atrás se: o Zomboid ficar diferente de antes; o `server` não ficar `healthy` em 2 minutos; ou aparecer um erro que não está na tabela do `deploy.md`. Desfazer tudo é um comando, em `<pasta-do-painel>/deploy`:

```bash
docker compose down
```

O jogo não depende do painel, e os dados do painel ficam guardados no volume.

## Depois

- [ ] Um dia de uso no tablet.
- [ ] Anotar nas issues [#51](https://github.com/moraesrayanne/home-dash/issues/51), [#52](https://github.com/moraesrayanne/home-dash/issues/52) e [#54](https://github.com/moraesrayanne/home-dash/issues/54) o que funcionou, sem endereço nem IP.
- [ ] Backup diário fora da VPS ([#55](https://github.com/moraesrayanne/home-dash/issues/55)): até ele existir, perder a VPS é perder as fotos e as configurações.
