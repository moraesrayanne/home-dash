# Operação do dia a dia

Comandos para olhar, reiniciar e consertar o painel que já está no ar. Rodam na VPS, em `<pasta-do-painel>/deploy`. Os marcadores e os avisos do começo do [`deploy.md`](deploy.md) valem aqui.

> [!NOTE]
> A cópia e a restauração do banco e a troca de senha rodam no CI a cada mudança na pilha. Na VPS, nada disto foi testado ainda.

## Está tudo bem?

```bash
docker compose ps
docker stats --no-stream
df -h /
```

O `server` deve estar `healthy`. Do seu computador, `curl.exe https://<dominio>/api/health` responde `"status":"ok"` e a versão.

## Ver os logs

```bash
docker compose logs --since 1h server
docker compose logs --tail 100 caddy
docker compose logs -f server
```

O último acompanha ao vivo; saia com Ctrl+C. Cada contêiner guarda no máximo 30 MB. Os logs não têm senhas nem tokens, mas têm **endereços IP**: não os cole em issue ou PR.

## Reiniciar, parar e ligar

| O que você quer | Comando |
| --- | --- |
| Reiniciar o painel | `docker compose restart server` |
| Aplicar uma mudança no `.env` | `docker compose up -d --wait` |
| Aplicar uma mudança no Caddy | `docker compose up -d --no-deps --force-recreate caddy` |
| Parar | `docker compose stop` |
| Ligar de novo | `docker compose up -d --wait` |

Reiniciar não desconecta ninguém nem perde dados. Se a VPS reiniciar, o painel volta sozinho, a menos que tenha sido parado com `stop`.

## Esqueci a senha, ou perdi o tablet

```bash
docker compose exec server node apps/server/dist/cli/main.js reset-password
```

Pede a senha nova duas vezes e **encerra todos os logins**. Depois, entre de novo em cada aparelho.

- **Bloqueado por errar a senha:** espere o tempo que a tela mostra (até 15 minutos) ou reinicie o `server`, que zera a contagem.
- **Tablet perdido:** troque a senha. Os tokens do Google ficam no servidor, não no tablet.

## Cópia do banco

```bash
./backup-db.sh <pasta-de-copias>/<nome>.db
```

Funciona com o painel no ar e confere a cópia no fim. Para restaurar: `./restore-db.sh <arquivo>` e depois `docker compose up -d --wait`.

> [!WARNING]
> A cópia **não** inclui as fotos nem a `HD_ENCRYPTION_KEY`, e fica na mesma VPS: não protege contra a perda da máquina. O backup diário, com fotos e fora da VPS, é a [issue #55](https://github.com/moraesrayanne/home-dash/issues/55) e ainda não existe.

A cópia tem dados pessoais e tokens criptografados. Nunca a coloque no Git.

## O painel atrapalha o Zomboid?

O Compose limita o painel a 1,5 processador e 640 MB no total, então ele não toma a máquina. Se o jogo travar:

1. Rode `docker stats --no-stream` e veja quem usa mais.
2. Na dúvida, `docker compose stop`. O jogo não depende do painel.
3. O momento de risco é o **build** de uma versão nova, que não segue esses limites. Faça com o jogo desligado.

## Problemas comuns

| Sintoma | O que fazer |
| --- | --- |
| Tablet diz "Sem conexão" | Abra `https://<dominio>` no celular, fora do Wi-Fi. Se abrir, o problema é o Wi-Fi ou o tablet; se não, `docker compose ps` |
| Erro 502 | `docker compose logs --tail 50 server` |
| `server` parou com código 137 | Faltou memória. Anote o que estava sendo feito e reinicie |
| Google pede para reconectar | Pelo computador, abra Configurações, Conexões (`https://<dominio>/conexoes`) |
| Clima não aparece no tablet | [`tablet.md`, seção 4](tablet.md#4-entrar-e-dar-a-localização) |
| Disco enchendo | `docker system df`. Não use `prune` sem ler a [seção 11 do `deploy.md`](deploy.md#11-limpar-versões-antigas) |
