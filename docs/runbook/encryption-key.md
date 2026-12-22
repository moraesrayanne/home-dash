# Chave de criptografia das credenciais

Os tokens OAuth e as chaves de API ficam no banco cifrados com AES-256-GCM (um IV novo a cada gravação). A chave vem da variável de ambiente `HD_ENCRYPTION_KEY` e **nunca** fica no repositório nem no volume do banco: um backup do banco sozinho não abre os tokens.

> [!WARNING]
> Sem a chave, os tokens gravados não podem ser lidos. Guarde uma cópia da chave fora da VPS (por exemplo, no gerenciador de senhas), separada dos backups do banco.

## Gerar uma chave

32 bytes aleatórios em base64:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
```

Coloque o resultado em `HD_ENCRYPTION_KEY` no ambiente do servidor. Em produção (ou com `HD_ENV=real`) o servidor não sobe sem ela.

## Rotacionar a chave

A recriptografia é feita por `reencryptCredentials(db, cifraAntiga, cifraNova)` (`apps/server/src/platform/db`), numa única transação: ou todas as linhas passam para a chave nova, ou nenhuma muda. Passos:

1. Faça um backup do banco.
2. Gere a chave nova (acima) e guarde-a.
3. Pare o servidor.
4. Execute a recriptografia com a chave antiga e a nova.
5. Troque `HD_ENCRYPTION_KEY` pela chave nova e suba o servidor.

> [!NOTE]
> O comando de linha de comando que executa o passo 4 ainda não existe: ele entra junto com os demais comandos da pasta `cli/`. Se a chave for perdida ou trocada sem recriptografar, basta reconectar cada integração (os tokens são regravados).
