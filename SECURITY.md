# Política de segurança

## Como reportar uma vulnerabilidade

**Não abra uma issue pública, não comente em PRs e não publique detalhes em nenhum lugar aberto.**

Use o relato privado do GitHub: aba **Security** do repositório, **Report a vulnerability**. Só quem mantém o projeto vê o relato. Não inclua senhas, tokens, chaves, IPs ou dados reais; use valores inventados.

## O que está no escopo

O código deste repositório (`apps/web`, `apps/server`, `apps/agent`, `packages/shared`) e os arquivos de publicação (Docker Compose, Caddy, workflows): falhas de login e sessão, vazamento de tokens, acesso indevido ao WebSocket ou ao endpoint do agente, execução indevida de comandos da casa.

**Fora do escopo:** serviços de terceiros (Google, Tuya, Spotify, ConnectLife), a configuração da VPS e do firewall, e ataques que exigem acesso físico ao tablet ou ao PC.

## Versões suportadas

Recebe correção de segurança a última versão publicada na `main` (a tag `vX.Y.Z` mais recente); antes disso, a `develop`.
