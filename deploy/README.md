# Deploy (Docker Compose)

Pilha de produção do painel: `server` (que também serve o frontend), `caddy` (HTTPS) e volumes para os dados. O projeto Compose se chama `home-dash`, para não colidir com o do servidor de Project Zomboid.

> [!NOTE]
> Colocar no ar na VPS é a tarefa E4-01 e só acontece com o "sim" explícito da mantenedora. Este diretório serve para testar local.

## Teste local

```powershell
cd deploy
Copy-Item .env.example .env
# Para testar local, troque HD_DOMAIN por localhost no .env
docker compose build
docker compose up -d
docker compose ps          # server deve ficar "healthy"
curl.exe -k https://localhost/api/health
docker compose down
```

O `-k` é necessário porque, com `localhost`, o Caddy usa um certificado local não confiável.

## Como é montado

- Só o Caddy publica portas (80 e 443). O `server` escuta na rede interna do Compose, porta 3000.
- O `server` roda sem privilégios (usuário `node`), com sistema de arquivos somente leitura; só `/data` (volume `data`, para SQLite e fotos) e `/tmp` aceitam escrita.
- Limites: `server` 1 CPU e 512 MB; `caddy` 0,5 CPU e 128 MB. Ajuste depois de medir na VPS.
- A imagem do `server` é construída por `apps/server/Dockerfile` (contexto na raiz do repositório). Nenhum segredo entra na imagem: variáveis vêm de `deploy/.env` (ignorado pelo Git).
- O `Caddyfile` é provisório; o domínio e os cabeçalhos finais vêm na E4-01.
