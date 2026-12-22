# Tablet: Fully Kiosk no Galaxy Tab

Como deixar o painel em tela cheia, sempre ligado e se recuperando sozinho.

> [!NOTE]
> **Ainda não testado no tablet.** Os nomes das opções do Fully Kiosk foram conferidos na [documentação oficial](https://www.fully-kiosk.com/docs/en/configuration) em 2026-12-22. Os menus da Samsung mudam com a versão do sistema: os caminhos que não vieram de uma página oficial estão marcados com "confira".

Marcador usado aqui: `<dominio>` é o endereço do painel, que não fica neste repositório.

## Antes de começar

- O painel já abre em `https://<dominio>` no navegador do computador, com o cadeado normal ([primeira publicação](primeira-publicacao.md)).
- A senha do painel está à mão.
- **Decisão sua: a licença PLUS.** Várias opções deste guia são PLUS, inclusive a **localização** (o clima do cartão depende dela) e o modo quiosque. Em 2026-12-22 a [página da licença](https://www.fully-kiosk.com/docs/en/legal/fully-plus-license) dizia 8,90 euros ou 10,99 dólares, mais imposto, uma vez por aparelho. Dá para experimentar tudo antes, com uma marca d'água. Recomendação: configure, use alguns dias e só então compre.

## 1. Android

1. **Atualize** o tablet e o app **Android System WebView** (ou o Chrome) na Play Store. É ele que desenha o painel dentro do Fully Kiosk.
2. **Localização ligada:** em Configurações, Localização.
3. **Bateria:** em Configurações, Bateria, [Proteção da bateria](https://www.samsung.com/latin_en/support/galaxy-battery/battery-protection-tips/), escolha **Máxima** com o limite de **85%**. A escolha do limite (80, 85, 90 ou 95%) existe a partir da One UI 7. As páginas da Samsung falam de celulares; confira no tablet.
4. **Bloqueio de tela:** em Configurações, Tela de bloqueio, escolha **Nenhum**, para o painel voltar sozinho depois de reiniciar. Consequência: quem pegar o tablet entra nele. Por isso, não deixe contas pessoais nele além do necessário.
5. **Acordar com toque:** ligue "Tocar duas vezes para ligar a tela", em Recursos avançados, Movimentos e gestos (confira). Com a tela apagada, é o sistema que percebe o toque, [não o Fully Kiosk](https://www.fully-kiosk.com/docs/en/faq/tap2wake).
6. **Horário automático:** em Gerenciamento geral, Data e hora.

## 2. Instalar o Fully Kiosk

1. Na Play Store, instale o **Fully Kiosk Browser** (`de.ozerov.fully`).
2. Tire o app da economia de bateria: Configurações, Aplicativos, Fully Kiosk, Bateria, **Sem restrição** (confira).
3. Abra o app e, em **Start URL**, escreva `https://<dominio>/`. Precisa ser `https`: sem ele o navegador não entrega a localização.
4. Para abrir as configurações depois, arraste da borda esquerda para a direita. Com a navegação por gestos, segure um instante na borda antes de arrastar.

## 3. Opções do Fully Kiosk

As que têm "PLUS" pedem a licença.

| Grupo | Opção | Valor | Para quê |
| --- | --- | --- | --- |
| Web Content Settings | Start URL | `https://<dominio>/` | O painel |
| Web Content Settings | Enable Geolocation Access (PLUS) | Ligada | Clima do lugar onde o tablet está |
| Web Browsing Settings | Enable Pull to refresh | Desligada | Não recarregar sem querer |
| Web Browsing Settings | Wait for Network Connection | Ligada | Ao reiniciar, esperar o Wi-Fi antes de abrir |
| Web Auto Reload | Auto Reload after Page Error | 30 | Tentar de novo a cada 30 s com o servidor fora do ar |
| Web Auto Reload | Auto Reload on Network Reconnect | Ligada | Voltar depois de uma queda do Wi-Fi |
| Web Auto Reload | Auto Reload on Idle | 0 (desligada) | O painel já se atualiza e reconecta sozinho |
| Web Auto Reload | Delete Cookies on Auto Reload | **Desligada** | Ligada, ela apagaria o login |
| Web Auto Reload | Delete Webstorage on Auto Reload | **Desligada** | Ligada, ela apagaria a última posição do clima |
| Device Management | Keep Screen On | Ligada | Tela sempre ligada |
| Device Management | Screen Brightness | A gosto | Vazio usa a do sistema |
| Device Management | Unlock Screen | Ligada | Aparecer por cima do bloqueio de tela |
| Device Management | Launch on Boot | Ligada | Abrir depois de reiniciar |
| Power Settings | Schedule Wakeup and Sleep (PLUS) | Por exemplo, dormir 00:00 e acordar 06:30 | Apagar de madrugada |
| Other Settings | Restart Fully After Crash (PLUS) | Ligada | Voltar se o app travar |
| Other Settings | Restart Fully After Update (PLUS) | Ligada | Voltar depois de uma atualização (precisa do modo quiosque) |

A tela cheia fica no grupo **Toolbars and Appearance**: deixe **desligadas** todas as opções que começam com "Show", como **Show Status Bar** e **Show Action Bar**.

> [!WARNING]
> A [lista de problemas conhecidos](https://www.fully-kiosk.com/docs/en/features/known-issues) do Fully Kiosk diz que alguns aparelhos Samsung encerram apps com a tela apagada, e que não há contorno. A [página de energia](https://www.fully-kiosk.com/docs/en/configuration/power) avisa também que alguns aparelhos não acordam na hora marcada. Se isso acontecer no seu, desligue o agendamento e use o **Screensaver** (PLUS) com brilho 0: a tela fica preta, mas ligada, e acorda com um toque.

## 4. Entrar e dar a localização

1. Entre no painel com a senha. O login dura 30 dias sem uso e se renova sozinho enquanto o painel é usado.
2. No Início, o cartão de clima pede a localização. O **Android** pergunta se o Fully Kiosk pode ver a localização: escolha **Durante o uso do app** e **Precisa** ou **Aproximada** (o painel arredonda para cerca de 1 km de qualquer forma).
3. Negou sem querer? Configurações, Aplicativos, Fully Kiosk, Permissões, Localização, **Permitir durante o uso do app**. Depois toque no botão do cartão de clima.

Se o clima não aparecer, confira nesta ordem: o endereço começa com `https`; a localização do Android está ligada; o app tem a permissão; **Enable Geolocation Access** está ligada.

> [!IMPORTANT]
> **Conecte a conta do Google pelo computador ou pelo celular, não pelo tablet.** O Google recusa o login dentro de apps como o Fully Kiosk (erro `disallowed_useragent`). A conexão é do servidor: feita uma vez em Configurações, Conexões (`https://<dominio>/conexoes`), ela vale para todos os aparelhos.

## 5. Modo quiosque, por último

Ligue só depois que todo o resto funcionar: ele dificulta sair do app.

1. Em **Kiosk Mode (PLUS)**, troque primeiro o **Kiosk Mode PIN**. O padrão é `1234`, e com o campo vazio não há PIN. Guarde o novo no gerenciador de senhas.
2. Veja qual é o **Kiosk Exit Gesture**. O padrão é arrastar da esquerda.
3. Ligue **Disable Home Button** e **Disable Status Bar**.
4. Ligue **Enable Kiosk Mode** e aceite as permissões e o pedido para ser o app de início.
5. **Teste a saída na hora:** faça o gesto, digite o PIN e saia. Depois ligue de novo.

> [!WARNING]
> Deixe **Lock Safe Mode** desligada: pela documentação, ela não pode ser desfeita. Sem ela, o modo de segurança do Android continua sendo a saída de emergência se você [perder o PIN](https://www.fully-kiosk.com/docs/en/faq/exit).

A partir do Android 12, o próprio Fully Kiosk avisa que o bloqueio não é total. Para uma casa, basta para evitar saídas sem querer.

## 6. Conferir

- [ ] Reinicie o tablet: o painel abre sozinho, em tela cheia, já logado.
- [ ] A hora e a saudação estão certas.
- [ ] O clima é o do lugar certo.
- [ ] Desligue o Wi-Fi por 1 minuto: aparece o aviso de sem conexão, e o painel volta sozinho.
- [ ] De manhã, a tela acordou no horário.
- [ ] Um toque (ou dois) acorda a tela de madrugada.
- [ ] A bateria para em 85%.

Anote na [issue #54](https://github.com/moraesrayanne/home-dash/issues/54) o que não funcionou, sem endereço nem senha.
