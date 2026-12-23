# Publicar o painel na VPS

Como colocar uma versão no ar, atualizar e voltar atrás. Para a primeira vez, siga o roteiro curto em [`primeira-publicacao.md`](primeira-publicacao.md), que chama as seções daqui na ordem certa.

> [!WARNING]
> Todo comando que muda a VPS só roda com o "sim" da mantenedora, numa sessão local com SSH.

> [!NOTE]
> **O que já foi provado e o que não foi.** O CI constrói a imagem, sobe a pilha inteira nos dois modos (seção 1) e testa login, WebSocket, fotos, cópia e restauração do banco ([`tools/deploy/smoke.mjs`](../../tools/deploy/smoke.mjs)). **Nada foi testado na VPS ainda:** certificado de verdade, firewall, convivência com o Zomboid e tempo do build lá.

## Como ler este guia

- Os comandos rodam **dentro da VPS**, por SSH, na pasta `<pasta-do-painel>/deploy`, a não ser que o texto diga outra coisa.
- Troque o que está entre `<` e `>`: `<dominio>` (o endereço, sem `https://`), `<tag>` (a versão, como `v0.1.0`), `<tag-anterior>`, `<pasta-do-painel>`, `<pasta-de-copias>` (fora da pasta do painel). Os valores reais nunca entram no Git, em issue ou em PR.
- Contêiner é um programa isolado, com os próprios arquivos. São dois: `server` (o painel e o banco) e `caddy` (a porta de entrada, que cuida do HTTPS). Volume é a pasta que guarda os dados e sobrevive quando o contêiner é recriado.

> [!WARNING]
> - Nunca rode `docker compose down -v`: o `-v` apaga o banco, as fotos e os certificados.
> - Nunca rode `docker compose config` sem `--quiet`: ele mostra os segredos do `.env` na tela.
> - Nunca rode `docker system prune` nem `docker volume prune`: a VPS tem também o Zomboid.

## 1. Escolher o modo: quem é o dono das portas 80 e 443

Só um programa pode atender as portas 80 e 443. O painel do repositório `district-zero`, que administra o Zomboid, tem o próprio Caddy nelas e já teve versões publicadas. Confira:

```bash
sudo ss -ltnp | grep -E ':(80|443)\s'
docker ps --format '{{.Names}}\t{{.Ports}}'
```

| Resultado | Modo |
| --- | --- |
| Nada aparece nas portas 80 e 443 | **A: direto.** O Caddy do painel usa as portas |
| Outro Caddy aparece nelas | **B: atrás do proxy que já existe.** O painel não abre porta nenhuma |

**Nunca pare o outro Caddy para liberar a porta:** isso tira do ar o painel do Zomboid.

### Modo B, em detalhe

O Caddy que já existe recebe o tráfego, cuida do certificado e repassa o `<dominio>` para o Caddy do painel, por uma rede do Docker que os dois compartilham.

1. No `district-zero`, publique uma versão com o [PR 430](https://github.com/moraesrayanne/district-zero/pull/430) e preencha no `deploy/.env` **dele**:

   ```
   DZ_SECOND_SITE_DOMAIN=<dominio>
   ```

   Ao subir, aquele projeto cria a rede `web-proxy` e o Caddy dele passa a atender o `<dominio>`. O passo a passo é a seção 2.5 do `docs/runbook/release.md` de lá. Até o painel subir, o endereço responde 502.

2. No `deploy/.env` do painel, ligue o segundo arquivo do Compose:

   ```
   COMPOSE_FILE=compose.yaml:compose.shared-proxy.yaml
   ```

> [!IMPORTANT]
> - **A ordem importa:** o `district-zero` primeiro, porque é ele que cria a rede. Não a crie à mão: o Compose dele recusa uma rede que não foi ele que fez.
> - Recriar aquele Caddy tira o painel do Zomboid do ar por alguns segundos; o jogo não é afetado.

Precisa do Docker Compose 2.24 ou mais novo (`docker compose version`).

## 2. Conferir a VPS antes

Estes comandos só leem. Anote os números: servem para comparar depois.

```bash
docker compose version
free -h
df -h /
docker stats --no-stream
uptime
```

| O quê | Para seguir | Por quê |
| --- | --- | --- |
| Memória, coluna `available` | 2 GB ou mais | O painel usa até 640 MB (512 do `server` e 128 do `caddy`); o resto é folga para o build |
| Disco livre | 5 GB ou mais | Imagem, sobras do build, banco e fotos |
| Zomboid | Desligado ou sem jogadores | O build usa bastante processador por alguns minutos |
| Horário | Longe das 03:00 | É a hora do backup do Zomboid |

Os mínimos de memória e disco são estimativas com folga, ainda não medidas na VPS. Se a VPS está abaixo deles, **pare** e decida antes: com pouca memória, o Linux encerra o programa que mais gasta, e esse programa é o jogo.

## 3. Domínio e firewall

1. No painel de DNS, crie um registro **A** do `<dominio>` para o IP da VPS. Se existir um registro AAAA (IPv6), ele também precisa apontar para a VPS; na dúvida, não crie.
2. Espere valer. Do seu computador:

   ```powershell
   nslookup <dominio>
   ```

3. No firewall do provedor, libere **80/TCP** e **443/TCP**. A 443/UDP é opcional. No modo B elas já devem estar liberadas.

> [!NOTE]
> O Docker abre as portas por fora do UFW (o firewall do Ubuntu). A proteção que vale é a do provedor. O `server` não publica porta nenhuma, e o CI confere isso.

## 4. Baixar o código

Sempre uma **tag**, nunca uma branch ([ADR-0001](../adr/0001-branches-and-releases.md)).

```bash
git clone https://github.com/moraesrayanne/home-dash.git <pasta-do-painel>
cd <pasta-do-painel>
git checkout <tag>
cd deploy
```

O Git avisa que está em "detached HEAD". É o esperado.

## 5. Criar o `.env`

É o arquivo de configuração, com os segredos. Fica só na VPS.

```bash
cp .env.example .env
chmod 600 .env
sed -i "s|^HD_ENCRYPTION_KEY=.*|HD_ENCRYPTION_KEY=$(openssl rand -base64 32)|" .env
nano .env
```

O terceiro comando cria a chave de criptografia direto no arquivo, sem mostrá-la. No editor, preencha:

- `HD_DOMAIN`: o `<dominio>`, sem `https://` e sem barra.
- `COMPOSE_FILE`: só no modo B.
- `HD_GOOGLE_CLIENT_ID` e `HD_GOOGLE_CLIENT_SECRET`: podem ficar vazios agora (seção 8).

Confira, sem mostrar valores:

```bash
grep -qE '^HD_ENCRYPTION_KEY=.{44}$' .env && echo "chave ok"
grep -q 'example.com' <(grep '^HD_DOMAIN=' .env) && echo "TROQUE O DOMINIO"
docker compose config --quiet && echo "arquivo ok"
```

> [!WARNING]
> Guarde uma cópia da `HD_ENCRYPTION_KEY` no gerenciador de senhas, **separada** das cópias do banco. Sem ela, a conta do Google precisa ser conectada de novo. Ver [`encryption-key.md`](encryption-key.md).

## 6. Construir e subir

```bash
docker compose build
docker compose up -d --wait
```

- O primeiro comando constrói a imagem. No CI leva cerca de um minuto; na VPS ainda não foi medido.
- O segundo sobe os contêineres e só termina quando o `server` está saudável. O banco é criado e migrado sozinho.
- No modo A, o Caddy pede o certificado nesse momento. Se o DNS ainda não aponta para a VPS, ele falha e tenta de novo mais tarde.

## 7. Criar a conta e conferir

Crie a conta logo depois de subir. A senha é digitada às escondidas, duas vezes, com 12 caracteres ou mais. Uma frase longa é melhor que símbolos.

```bash
docker compose exec server node apps/server/dist/cli/main.js create-user
```

Deve responder `Account created.`. Depois confira:

- [ ] `docker compose ps`: `server` com `healthy`. No modo B, nenhum dos dois mostra porta do host.
- [ ] Do seu computador, `curl.exe -I https://<dominio>` responde 200, sem reclamar do certificado, e mostra `Strict-Transport-Security`, `Content-Security-Policy` e `Permissions-Policy`.
- [ ] `curl.exe -I http://<dominio>` redireciona para `https://`.
- [ ] No navegador, o login funciona e o Início abre.
- [ ] O cartão de clima pede a localização e mostra o clima.
- [ ] `docker stats --no-stream` e `free -h`: compare com os números da seção 2.
- [ ] O Zomboid está como antes. Se estava desligado, ligue e entre no jogo.

## 8. Conta do Google (pode ficar para depois)

1. No Google Cloud, no cliente OAuth do tipo "Aplicativo da Web", cadastre o endereço de retorno `https://<dominio>/api/connect/google/callback`.
2. Publique o aplicativo como **Em produção**. Em "Teste", o acesso vence em 7 dias.
3. Preencha as duas variáveis no `.env` e rode `docker compose up -d --wait`.
4. Pelo **computador ou celular** (não pelo tablet), abra `https://<dominio>/conexoes` (Configurações, Conexões) e toque em "Conectar conta".

## 9. Atualizar para uma versão nova

Cópia do banco primeiro, sempre: é ela que permite voltar atrás.

```bash
mkdir -p <pasta-de-copias> && chmod 700 <pasta-de-copias>
git describe --tags
./backup-db.sh <pasta-de-copias>/antes-da-<tag>.db
docker tag home-dash-server:local home-dash-server:anterior
```

O segundo comando mostra a `<tag-anterior>`: anote. O último guarda a imagem atual, para voltar sem construir de novo. Depois:

```bash
git fetch --tags
git checkout <tag>
docker compose build
docker compose up -d --wait
docker compose up -d --no-deps --force-recreate caddy
```

- Compare o `.env` com o `.env.example` da versão nova: pode haver uma variável a mais.
- O último comando recria o Caddy, para valer uma mudança nos arquivos dele, que o `up` sozinho não percebe.
- O painel fica fora do ar por alguns segundos. O tablet volta sozinho.
- Refaça a conferência da seção 7.

## 10. Voltar atrás

Se algo deu errado, **volte primeiro e investigue depois**.

```bash
git checkout <tag-anterior>
docker tag home-dash-server:anterior home-dash-server:local
docker compose up -d --no-build --wait
docker compose up -d --no-deps --force-recreate caddy
```

Se o `server` não subir e `docker compose logs --tail 20 server` disser `migration(s) unknown to this server version`, a versão nova mudou o banco. Restaure a cópia feita antes de atualizar e suba de novo:

```bash
./restore-db.sh <pasta-de-copias>/antes-da-<tag>.db
docker compose up -d --no-build --wait
```

- O que mudou no painel depois da cópia se perde. As fotos continuam no volume, mas as enviadas depois da cópia deixam de aparecer.
- O banco substituído fica guardado no volume, como `before-restore.db`, até a próxima restauração.

Para tirar o painel do ar por completo, sem perder dados: `docker compose down` (sem `-v`).

## 11. Limpar versões antigas

Com a versão nova funcionando há alguns dias:

```bash
docker image rm home-dash-server:anterior
docker image ls home-dash-server
```

O cache do build (`docker builder prune`) é de toda a máquina, não só do painel. Apagá-lo não estraga nada, mas o próximo build do painel do Zomboid fica mais lento.

## Se não funcionar

| Sintoma | Causa provável | O que fazer |
| --- | --- | --- |
| `port is already allocated` | Outro programa usa 80 ou 443 | Pare e volte à seção 1: é o modo B |
| `set HD_ENCRYPTION_KEY in deploy/.env` | Falta a chave, ou você está em outra pasta | Rode em `deploy/`, com o `.env` da seção 5 |
| `network web-proxy ... could not be found` | A rede do modo B não existe | Subir antes o `district-zero`, na versão que cria a rede (seção 1) |
| `server` reinicia sem parar | Configuração inválida; o log diz qual variável, sem mostrar o valor | `docker compose logs --tail 30 server` |
| Certificado inválido no navegador | O DNS não aponta para a VPS ou a porta 80 está fechada | `docker compose logs --tail 50 caddy` |
| Erro 502 | O `server` não está no ar | `docker compose ps` e o log dele |
| O jogo ficou lento | O build ou o painel disputam recursos | `docker compose stop`; o jogo não depende dele |
