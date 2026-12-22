# PRD · Central Inteligente (Home Lab)

> Cópia do documento original (Claude Docs `KZ7EAFQzB15cjVTNsEWdUz`, 2026-12-14). Em caso de dúvida, vale a arquitetura quando as duas divergirem (ver `docs/architecture.md`, seção Diferenças).

2026-12-14 · Rayanne

## Resumo e objetivos

A Central Inteligente é um painel de parede feito sob medida num Galaxy Tab S10 FE na horizontal, ligado enquanto a usuária está acordada. Ele junta agenda, tarefas, clima, música, controle da casa e estatísticas do PC numa única tela, com visual e código 100% próprios.

**Problema.** A usuária quer ver o dia e controlar a casa de relance, sem pegar o celular, e esquece aniversários com frequência.

**Critérios de sucesso (propostos).**

| Objetivo | Como saberemos que deu certo |
|---|---|
| Ver o dia de relance | O Início mostra hora, próximo compromisso, clima e tarefas sem nenhum toque |
| Não esquecer aniversários | Aviso 3 dias antes e no dia, na parede e no celular |
| Controlar a casa por toque | Acender uma luz ou ativar uma cena em no máximo 2 toques a partir do Início |
| Acompanhar o PC | CPU, GPU, memória e temperaturas atualizados a cada cerca de 1 s, com alerta ao passar do limite |
| Ter controle total | Frontend e backend próprios, sem depender de uma plataforma fechada para a interface |

## Usuária, contexto e escopo

**Usuária.** Engenheira de software, única usuária do sistema. Quer programar o dashboard e ter controle sobre cada parte.

**Contexto de uso.** O tablet fica fixo na parede, na horizontal, olhado de longe e tocado com o dedo, ligado enquanto ela está acordada. O Wi-Fi no ponto da parede é bom. O PC é um notebook (Core i5-13420H, 24 GB de RAM, RTX 4050) que fica ligado só quando ela está por perto.

**Escopo por fase.**

| Dentro do MVP (fases 0 e 1) | Depois do MVP (fases 2 a 4) | Fora do produto |
|---|---|---|
| Hora, data e saudação | Controle da casa e cenas | Acesso de outras pessoas |
| Agenda do Google | Ar-condicionado | App de celular próprio (os avisos de aniversário chegam pelo Google Calendar) |
| Tarefas do Google | Spotify | Controle por voz |
| Clima | Estatísticas do PC e alerta | Raspberry Pi como ponte local |
| Aniversários | Fotos e modo ocioso |  |
| Barra de abas |  |  |

## Requisitos funcionais

Prioridade: Alta entra no núcleo da fase, Média e Baixa podem escorregar dentro dela.

| ID | Módulo | Requisito | Prioridade | Fase |
|---|---|---|---|---|
| RF-01 | Geral | Mostrar hora, dia da semana, data e saudação por período (bom dia, boa tarde, boa noite) | Alta | 0 |
| RF-02 | Geral | Barra de abas fixa: Início, Agenda, Casa, PC, Fotos | Alta | 0 |
| RF-03 | Geral | Indicadores de conexão da Casa e do PC no cabeçalho | Média | 2 |
| RF-04 | Geral | Notificações na tela: aviso que aparece por cima e some sozinho | Média | 1 |
| RF-10 | Agenda | Listar eventos de hoje e de amanhã do Google Calendar, com cor por calendário | Alta | 1 |
| RF-11 | Agenda | Destacar o próximo compromisso com contagem regressiva e marcar o que está acontecendo agora | Alta | 1 |
| RF-12 | Agenda | Tela Agenda dedicada, com navegação por dia e por semana | Média | 1 |
| RF-20 | Tarefas | Listar tarefas pendentes do Google Tasks, com data de vencimento | Alta | 1 |
| RF-21 | Tarefas | Concluir uma tarefa com um toque | Alta | 1 |
| RF-22 | Tarefas | Isolar o provedor atrás de uma interface `TaskProvider`, para trocar de ferramenta | Média | 1 |
| RF-30 | Aniversários | Ler um calendário dedicado de aniversários no Google Calendar | Alta | 1 |
| RF-31 | Aniversários | Faixa discreta de 3 a 1 dia antes e destaque grande no dia, mantido o dia todo, sem botão de "dado" | Alta | 1 |
| RF-32 | Aniversários | Lembretes (3 dias antes e no dia) também no celular, pelo app do Google Calendar | Alta | 1 |
| RF-40 | Clima | Temperatura atual, máxima, mínima, condição e previsão, via Open-Meteo | Alta | 1 |
| RF-50 | Casa | Ligar e desligar dispositivos e ajustar brilho e cor | Alta | 2 |
| RF-51 | Casa | Cenas (Trabalhar, Jogar, Relaxar, Desligar tudo) que acionam vários dispositivos | Alta | 2 |
| RF-52 | Casa | Controlar o ar-condicionado Hisense: ligar, desligar e temperatura | Média | 2 |
| RF-53 | Casa | Mostrar o estado real de cada dispositivo, inclusive offline | Média | 2 |
| RF-60 | Música | Mostrar o que está tocando no Spotify | Média | 3 |
| RF-61 | Música | Play, pausa, anterior e próxima | Média | 3 |
| RF-70 | PC | CPU, GPU, memória, VRAM e temperaturas em tempo real | Média | 3 |
| RF-71 | PC | Mini-gráfico do último minuto em cada métrica | Baixa | 3 |
| RF-72 | PC | Mostrar "PC desligado" após cerca de 5 s sem sinal do agente | Média | 3 |
| RF-73 | PC | Alerta de temperatura crítica com limites ajustáveis, tela vermelha e alarme sonoro opcional | Média | 3 |
| RF-80 | Fotos | Galeria e slideshow a partir de uma pasta própria no VPS | Baixa | 4 |
| RF-81 | Fotos | Envio de fotos por uma página do próprio dashboard, com redimensionamento para 1920 px | Baixa | 4 |
| RF-82 | Fotos | Modo ocioso com fotos e relógio, e volta ao painel ao toque | Baixa | 4 |

## Experiência e direção visual

A direção visual preferida é o estilo **glass da Apple**: superfícies translúcidas, tipografia limpa e pouca decoração. A definição final ainda está aberta: seis direções do Início foram exploradas num  e nenhuma foi aprovada.

**Princípios**

- Útil antes de decorativo: nada de enfeites que não carreguem informação
- Tela de 1280×800 na horizontal, lida a cerca de 1,5 m, com hora e valores principais bem grandes
- Alvos de toque de pelo menos 56 px
- Um único acento de cor. Cor extra só para estado (online, alerta, urgente), e nunca como único sinal
- Texto em pt-BR, números com vírgula decimal e unidade sempre visível

**Estados que o design precisa cobrir**

- Aniversário: faixa discreta antes, destaque grande no dia
- Alerta de temperatura do PC: tela inteira em vermelho, com alarme opcional
- Notificações que aparecem por cima e somem
- Cena acionada, com confirmação visual
- PC ligado e desligado, casa online e offline
- Falha em uma integração: aviso discreto no card, sem derrubar a tela
- Carregando e vazio (sem eventos, sem tarefas, nada tocando)
- Modo ocioso com fotos e relógio

**Entregáveis de design.** Telas em todos os estados acima, um design system com tokens (variáveis CSS e objeto TypeScript) e uma especificação de componentes para React, no mesmo formato já usado no projeto District Zero.

## Requisitos não funcionais

| Área | Requisito |
|---|---|
| Segurança | O painel fica atrás do Tailscale ou exige login, porque mostra a agenda e controla a casa. Tokens ficam só no backend, nunca no tablet. |
| Resiliência | Cada integração falha sozinha: o card mostra o último valor com um aviso, e o resto da tela segue funcionando. |
| Tempo real | Estatísticas do PC e estado dos dispositivos chegam por WebSocket ou SSE, sem recarregar a página. |
| Kiosk | Fully Kiosk Browser: tela sempre ligada, apagar de madrugada por agenda, acordar ao toque, recarregar sozinho se a página travar. |
| Bateria | Proteção de 85% já ativa no tablet. |
| Manutenção | Cada integração fica atrás de uma interface (`TaskProvider`, driver do ar-condicionado), para trocar sem reescrever o resto. |
| Idioma e fuso | pt-BR e America/Sao_Paulo. |
| Acessibilidade | Contraste de texto de pelo menos 4,5:1 e alvos de toque de 56 px ou mais. |
| Movimento | Respeitar a preferência de reduzir movimento do sistema. |

## Arquitetura, stack e integrações

O diagrama completo está no . Em resumo, o tablet e o PC falam com o backend no VPS pelo Tailscale, e o backend fala com os serviços externos.

| Camada | Decisão |
|---|---|
| Tablet | Galaxy Tab S10 FE com Fully Kiosk Browser |
| Frontend | Vite + React, servido pelo VPS |
| Backend | Node, no VPS Hostinger KVM 4 (4 vCPU, 16 GB, 200 GB), que já roda o servidor de Project Zomboid |
| Rede | Tailscale entre tablet, PC e VPS |
| Agente do PC | Programa em Node no Windows. Lê CPU e memória com `systeminformation`, a GPU com `nvidia-smi` e a temperatura da CPU pelo LibreHardwareMonitor. Envia por WebSocket a cada segundo. |
| Armazenamento | Tokens OAuth e fotos no VPS. Banco local para cache, SQLite a confirmar. |

| Integração | Como | Observação |
|---|---|---|
| Google Calendar e Tasks | OAuth, API REST | Publicar o app como "In production" para o token não expirar em 7 dias |
| Aniversários | Calendário dedicado, eventos anuais do tipo `birthday` | A API só permite alterar cor, título e lembretes |
| Open-Meteo | API pública, sem chave | Cidade a confirmar |
| Nominatim (OpenStreetMap) | API pública, sem chave | Só o nome da cidade; exige crédito e pouco uso |
| Spotify | API em Development Mode | Exige Premium na conta dona do app, limite de 5 usuários |
| Dispositivos Tuya | Controle local (`tuyapi`) pelo Tailscale ou pela nuvem da Tuya | Reparear um aparelho muda a chave local |
| Ar-condicionado Hisense | ConnectLife, com a integração comunitária connectlife-ha como referência | Sem API local. Em módulo isolado, com plano B por controle IR |

## Fases de entrega

O MVP são as fases 0 e 1. A fase 2 só começa depois do teste do ar-condicionado no ConnectLife. Os critérios de aceite são propostos e podem ser ajustados.

| Fase | Entrega | Critério de aceite |
|---|---|---|
| 0 · Base | Vite + React, Node no VPS, Tailscale, Fully Kiosk, layout base, hora e saudação | O tablet abre o painel em tela cheia pelo Tailscale, mostra hora e saudação corretas e recarrega sozinho se a página travar |
| 1 · Dia a dia (MVP) | Google Calendar, Google Tasks, clima, aniversários, abas, notificações | O Início mostra dados reais de agenda, tarefas e clima. Concluir uma tarefa aparece no Google Tasks. Um aniversário surge 3 dias antes, ganha destaque no dia e avisa no celular. |
| 2 · Casa | Luzes, fitas, tomadas, cenas, ar-condicionado | Uma cena aciona todos os dispositivos em até 3 s. Dispositivo offline aparece como tal. O ar tem leitura e escrita, ou o plano B por IR está decidido. |
| 3 · Mídia e PC | Spotify, agente do PC, alerta de temperatura | Tocando agora e controles funcionam. As métricas do PC atualizam a cada cerca de 1 s. "PC desligado" aparece em cerca de 5 s. O alerta dispara acima do limite. |
| 4 · Fotos e ocioso | Galeria, slideshow, envio de fotos, modo ocioso | O modo ocioso entra após o tempo configurado e volta ao painel com um toque |

## Riscos e mitigações

| Risco | Impacto | Mitigação |
|---|---|---|
| O ar-condicionado Hisense não tem API local e a integração via ConnectLife é não oficial | Controle do ar pode não ser confiável | Testar na chegada do aparelho, manter um módulo "driver" isolado e ter como plano B um controle IR (Broadlink), sem estado real |
| Spotify em Development Mode exige Premium na conta dona e reduziu endpoints desde fevereiro de 2026 | Tocando agora ou controles podem perder recursos | Conferir o changelog antes da fase 3 e degradar para somente leitura se preciso |
| Token OAuth do Google expira em 7 dias em modo "Testing" | Painel perde agenda e tarefas | Publicar o app como "In production" |
| Temperatura da CPU no Windows exige leitura direta do hardware | Sem leitura confiável | LibreHardwareMonitor como administrador, com HWiNFO como alternativa |
| Reparear um dispositivo Tuya muda a chave local | Controle local deixa de funcionar | Guardar as chaves e ter a nuvem da Tuya como reserva |
| O painel mostra a agenda e controla a casa | Exposição de dados e de controles | Tailscale ou login, e tokens só no backend |
| Eventos de aniversário criados pela API podem não notificar no celular | Perde-se o aviso fora de casa | Testar com um evento real antes de depender disso |
| O PC fica desligado boa parte do tempo | Estatísticas e controle local indisponíveis | Estado "PC desligado" e nuvem como reserva para a casa |
| Tablet sempre no carregador | Bateria pode inchar | Proteção de 85% já ativa |

## Questões em aberto e backlog

**Em aberto**

- [ ] Direção visual final do Início (estilo glass da Apple, ainda sem versão aprovada)
- [ ] O ar-condicionado Hisense lê e escreve pelo ConnectLife? (aparelho chega esta semana)
- [ ] Eventos de aniversário criados pela API disparam notificação no celular?
- [ ] Quais endpoints do Spotify continuam disponíveis depois das mudanças de fevereiro de 2026?
- [x] Cidade usada no clima: a da localização do aparelho, sem cidade padrão (o rascunho usava Belo Horizonte)
- [ ] Visual do modo ocioso
- [ ] Suporte de parede do tablet
- [ ] Conteúdo das telas Agenda e Fotos, que no rascunho foram assumidos e não confirmados
- [ ] Banco de dados do backend (SQLite ou outro)

**Backlog futuro (fora do escopo atual)**

- Status do servidor de Project Zomboid
- Lembretes de remédio
- Contagens regressivas e pomodoro
- Notícias
- Câmeras
- Immich para fotos
- Raspberry Pi como ponte local da casa
- Trocar o Google Tasks pelo Todoist
