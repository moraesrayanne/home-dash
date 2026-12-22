# Deploy (Docker Compose)

Pilha de produção do painel: `server` (que também serve o frontend), `caddy` (HTTPS) e volumes para os dados. O projeto Compose se chama `home-dash`, para não colidir com os do servidor de Project Zomboid.

> [!NOTE]
> Colocar no ar na VPS só acontece com o "sim" explícito da mantenedora. O passo a passo está em [`docs/runbook/primeira-publicacao.md`](../docs/runbook/primeira-publicacao.md).

| Arquivo | O que é |
| --- | --- |
| `compose.yaml` | A pilha |
| `compose.shared-proxy.yaml` | Complemento para quando outro proxy da máquina já usa as portas 80 e 443 |
| `panel.caddy` | Cabeçalhos de segurança e proxy, comuns aos dois modos |
| `Caddyfile`, `Caddyfile.shared-proxy` | A entrada de cada modo |
| `.env.example` | As variáveis, com valores de exemplo |
| `backup-db.sh`, `restore-db.sh` | Cópia e restauração do banco |

## Teste local

O CI já faz isto a cada mudança na pilha (job `docker`, [`tools/deploy/smoke.mjs`](../tools/deploy/smoke.mjs)). Numa máquina com Docker:

```powershell
cd deploy
Copy-Item .env.example .env
# No .env: HD_DOMAIN=localhost e uma HD_ENCRYPTION_KEY gerada na hora
docker compose build
docker compose up -d --wait
curl.exe -k https://localhost/api/health
docker compose down
```

O `-k` é necessário porque, com `localhost`, o Caddy usa um certificado local não confiável.

## Como é montado

- Só o Caddy publica portas (80 e 443). O `server` escuta na rede interna do Compose, porta 3000.
- O `server` roda sem privilégios (usuário `node`), com sistema de arquivos somente leitura; só `/data` (volume `data`, para SQLite e fotos) e `/tmp` aceitam escrita.
- Limites: `server` 1 CPU e 512 MB; `caddy` 0,5 CPU e 128 MB. Logs: até 30 MB por contêiner.
- Memória do `server` medida no CI em 2026-12-22: pico de 104 MB antes das fotos e de 349 MB no pior caso (PNG entrelaçado de 24 megapixels e 16 bits), sem processo encerrado por falta de memória. O pico inclui o cache de arquivos. Falta medir na VPS.
- A imagem do `server` ocupa 501 MB em disco.
- A imagem do `server` é construída por `apps/server/Dockerfile` (contexto na raiz do repositório). Nenhum segredo entra na imagem: variáveis vêm de `deploy/.env` (ignorado pelo Git).
- As imagens de base são fixadas por versão e digest; o Dependabot propõe as atualizações.
