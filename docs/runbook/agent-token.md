# Token do agente do PC

O agente do PC fala com o servidor em `/ws/agent`. Para isso ele precisa de **duas coisas**: um token e uma conexão vinda da rede do Tailscale. O tablet e o web usam outro endpoint (`/ws`), com o cookie de login.

## Gerar ou trocar o token

Dentro do container do servidor (via SSH ou Tailscale):

```powershell
node apps/server/dist/cli/main.js create-agent-token
```

- O token aparece **uma única vez** (na saída padrão; o aviso vai para a saída de erro). O banco guarda só o hash.
- Rodar o comando de novo **troca** o token: o antigo para de valer na hora e o agente precisa ser reconfigurado.
- Guarde o token no gerenciador de senhas e na configuração do agente no PC. Nunca em Git, issue, PR ou log.
- Perdeu o token ou suspeita que vazou: rode o comando de novo e atualize o agente.

## Rede permitida

O servidor confere o IP de origem da conexão contra `HD_AGENT_NETWORKS`, uma lista de faixas CIDR separadas por vírgula. Padrão em produção: as faixas do Tailscale (`100.64.0.0/10` e `fd7a:115c:a1e0::/48`). Em desenvolvimento (`HD_ENV=sim`) o padrão inclui também o loopback (`127.0.0.0/8` e `::1/128`), para testar na própria máquina.

Atrás do Caddy, o IP vem do cabeçalho `X-Forwarded-For` (`HD_TRUST_PROXY=true`). Por isso o Caddy **não deve** encaminhar o `/ws/agent` pela porta pública: um cliente da internet jamais pode chegar a esse endpoint. O `deploy/panel.caddy` responde 404 a `/ws/agent` no endereço público.

Para o agente chegar ao endpoint pela rede privada, há duas opções (a escolha e a configuração na VPS ficam para E4-03, com o "sim" da mantenedora):

1. **Segundo bloco no Caddy, preso ao IP do Tailscale da VPS** (recomendada): um site à parte, com `bind <IP do Tailscale da VPS>`, que encaminha só `/ws/agent` para `server:3000`. O IP real do PC chega ao servidor e é conferido contra as faixas.
2. **Porta do container presa ao Tailscale**: publicar a porta do `server` apenas no IP do Tailscale da VPS.

## Como o servidor recusa

A recusa acontece antes de o WebSocket abrir:

| Situação | Resposta |
| --- | --- |
| `/ws` sem cookie de sessão válido | 401 |
| `/ws` com `Origin` de outro site | 403 |
| `/ws/agent` fora das redes permitidas | 403 |
| `/ws/agent` sem token, com token errado ou antigo | 401 |

Um navegador não enxerga o código HTTP de um upgrade recusado: só vê a conexão falhar. Clientes que não são navegadores (o agente) veem o 401 ou o 403.
