# Credenciais do Google

Como criar as chaves que ligam a agenda e as tarefas ao painel (E6-01). É uma tarefa da mantenedora: o ID do cliente e a chave secreta nunca vão para o Git, para uma issue ou para a conversa com a Claude.

## 1. Projeto e APIs

1. No [Google Cloud](https://console.cloud.google.com/), crie um projeto. No **modo Pessoal** o console cria um projeto próprio, sem organização: use esse.
2. Com **esse projeto selecionado**, ative a [Calendar API](https://console.cloud.google.com/apis/library/calendar-json.googleapis.com) e a [Tasks API](https://console.cloud.google.com/apis/library/tasks.googleapis.com). O botão passa de "Ativar" para "Gerenciar".

> [!WARNING]
> A ativação vale por projeto. Com as APIs ativas em outro projeto, a conta conecta, mas a agenda não chega.

Fora do modo Pessoal, crie a tela de consentimento com público **Externo** e publique o aplicativo como **Em produção**. Em "Teste", o acesso vence em 7 dias.

## 2. Cliente OAuth

Crie um cliente do tipo **Aplicativo da Web** e cadastre os endereços de retorno:

| Onde | Endereço |
| --- | --- |
| No PC, com `yarn dev` | `http://localhost:5173/api/connect/google/callback` |
| No PC, só o servidor | `http://localhost:3000/api/connect/google/callback` |
| Na VPS | `https://<dominio>/api/connect/google/callback` |

Guarde o ID e a chave secreta no gerenciador de senhas.

## 3. Ligar no PC

1. Copie `apps/server/.env.example` para `apps/server/.env`, que o Git ignora.
2. Preencha `HD_ENV=real`, `HD_ENCRYPTION_KEY` ([como gerar](encryption-key.md)), `HD_GOOGLE_CLIENT_ID` e `HD_GOOGLE_CLIENT_SECRET`, sem aspas nem espaços.
3. Reinicie o `yarn dev`.
4. Abra `http://localhost:5173`, toque na engrenagem do rodapé e em **Conexões** (ou vá direto a `http://localhost:5173/conexoes`), toque em "Conectar conta" e aceite **todas** as permissões. Deve aparecer "Conectado".

Na VPS, siga a seção 8 do [`deploy.md`](deploy.md).

## 4. O que o painel pode fazer

Ler a agenda, sem alterar, e ler e gravar as tarefas. Entram os calendários marcados como visíveis no Google Agenda.

## Se algo der errado

| Sintoma | O que ver |
| --- | --- |
| `redirect_uri_mismatch` | O endereço da barra e o cadastrado precisam ser idênticos: `localhost` não é `127.0.0.1` |
| Conectou, mas a agenda não chega | APIs ativas no projeto do cliente (passo 1); calendário visível no Google Agenda |
| "Google desconectado" | Conecte de novo em Configurações, Conexões (o aviso do cabeçalho leva até lá) |
| Desconecta a cada 7 dias | O aplicativo está em "Teste": publique |
| `disallowed_useragent` | Conecte pelo computador ou celular, não pelo tablet |

## Falta conferir

- [ ] O acesso continua válido depois de 7 dias no modo Pessoal. Conectado em 22/12/2026: conferir a partir de 30/12/2026.
