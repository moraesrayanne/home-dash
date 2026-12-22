# Design

Cópia do design da Central Inteligente para dentro do repositório, para que quem implementa telas (inclusive sessões na nuvem) leia o design sem depender do Claude Design. Tarefa E0-11.

- **Projeto de design (fonte):** [Central Inteligente: Telas HOME e Tablet](https://claude.ai/artifact/GTGn1jExsvaH711fcvCGaj) (id `GTGn1jExsvaH711fcvCGaj`), lido pelo conector de artefatos.
- **Tokens legíveis para a E2-01:** [`tokens.md`](tokens.md).
- **Quadro:** 1280 x 800 (Galaxy Tab S10 FE na horizontal). Fonte Geist.

## Direção visual aprovada

> [!NOTE]
> **Azul.** Decisão da mantenedora em **2026-12-22**: a direção Azul (telas `Azul*`) é a referência visual. Ela resolve a decisão em aberto do PRD e da issue E0-11.

O design system (`DS_*`) já está na paleta azul (fundo `#050B1A` a `#0A1A3A`, acento `#4F93FF`, cartões de vidro). As telas `Azul*` são as seis abas completas nessa direção. As telas por estado das abas (`screens/`) foram desenhadas com o mesmo design system.

## Como abrir os arquivos

Os `.dc.html` são HTML estático e abrem direto no navegador (duplo clique ou `file://`), sem servidor. Eles referenciam um `./support.js` que **não existe** no projeto de design (não há esse arquivo para copiar); sem ele a página renderiza normalmente, como conferido ao abrir `azul/AzulInicio.dc.html`. A fonte Geist vem do Google Fonts: sem internet cai em Inter/sans-serif.

## O que foi copiado

| Pasta | Conteúdo | Arquivos |
| --- | --- | --- |
| [`design-system/`](design-system/) | DS_01 a DS_12 | 12 |
| [`azul/`](azul/) | As seis telas da direção aprovada | 6 |
| [`screens/inicio/`](screens/inicio/) | Início: telas completas por estado | 7 |
| [`screens/agenda/`](screens/agenda/) | Agenda: telas completas por estado | 10 |
| [`screens/casa/`](screens/casa/) | Casa: telas completas por estado | 11 |
| [`screens/pc/`](screens/pc/) | PC: telas completas por estado | 9 |
| [`screens/fotos/`](screens/fotos/) | Fotos: telas completas por estado | 13 |

Total: 68 arquivos (cerca de 1,7 MB).

**Não copiados** (continuam no projeto de design; ver a seção "Fora desta cópia"): peças e variações de cartões (`Inicio_*`, `Ag_cal_*`, `Ag_dia_*`, `Ag_tk_*`, `Cs_sc_*`, `Cs_dv_*`, `Cs_dt_*`, `Pc_m_*`, `Pc_x_*`, `Pc_al_*`, `Ft_ft_*`, `Ft_lg_*`) e as direções exploradas e descartadas.

## Design system ([`design-system/`](design-system/))

| Arquivo | Assunto |
| --- | --- |
| [DS_01_Visao](design-system/DS_01_Visao.dc.html) | Visão geral, princípios e índice |
| [DS_02_Cores](design-system/DS_02_Cores.dc.html) | Todas as cores |
| [DS_03_Tipografia](design-system/DS_03_Tipografia.dc.html) | Escala tipográfica (31 estilos) |
| [DS_04_Espacamento](design-system/DS_04_Espacamento.dc.html) | Espaçamento, raios, efeitos e ícones |
| [DS_05_Layout](design-system/DS_05_Layout.dc.html) | Layout e tamanho dos cartões |
| [DS_06_Componentes](design-system/DS_06_Componentes.dc.html) | Cartão de vidro, botões, toggle, slider, chips, navegação |
| [DS_07_Cartao_SeuDia](design-system/DS_07_Cartao_SeuDia.dc.html) | Cartão Seu dia e seus estados |
| [DS_08_Cartao_Clima](design-system/DS_08_Cartao_Clima.dc.html) | Cartão Clima e condições |
| [DS_09_Cartao_Spotify](design-system/DS_09_Cartao_Spotify.dc.html) | Cartão Spotify e estados |
| [DS_10_Cartao_Casa](design-system/DS_10_Cartao_Casa.dc.html) | Cartão Sua casa e estados |
| [DS_11_Cartao_Tarefas](design-system/DS_11_Cartao_Tarefas.dc.html) | Cartão Tarefas e estados |
| [DS_12_Regras](design-system/DS_12_Regras.dc.html) | Regras de uso |

## Mapa das telas por aba

As seis abas da direção Azul: Início, Agenda, Casa, PC, Fotos e Configurações.

| Aba | Tela Azul (referência) | Telas por estado |
| --- | --- | --- |
| Início | [AzulInicio](azul/AzulInicio.dc.html) | [`screens/inicio/`](screens/inicio/) |
| Agenda | [AzulAgenda](azul/AzulAgenda.dc.html) | [`screens/agenda/`](screens/agenda/) |
| Casa | [AzulCasa](azul/AzulCasa.dc.html) | [`screens/casa/`](screens/casa/) |
| PC | [AzulPC](azul/AzulPC.dc.html) | [`screens/pc/`](screens/pc/) |
| Fotos | [AzulFotos](azul/AzulFotos.dc.html) | [`screens/fotos/`](screens/fotos/) |
| Configurações | [AzulConfig](azul/AzulConfig.dc.html) | só a tela Azul (não há estados desenhados) |

### Início ([`screens/inicio/`](screens/inicio/))

| Estado | Arquivo |
| --- | --- |
| Dia cheio | `InicioFull_DiaCheio` |
| Dia livre | `InicioFull_DiaLivre` |
| Carregando | `InicioFull_Loading` |
| Sem internet | `InicioFull_SemInternet` |
| Noite | `InicioFull_Noite` |
| Chuva | `InicioFull_Chuva` |
| Tempestade | `InicioFull_Tempestade` |

### Agenda ([`screens/agenda/`](screens/agenda/))

| Estado | Arquivo |
| --- | --- |
| Padrão | `Ag_Padrao` |
| Carregando | `Ag_Carregando` |
| Sem conexão | `Ag_SemConexao` |
| Dia livre | `Ag_DiaLivre` |
| Dia cheio | `Ag_DiaCheio` |
| Dia futuro | `Ag_DiaFuturo` |
| Aniversário | `Ag_Aniversario` |
| Visão semanal | `Ag_Semana` |
| Detalhe do evento | `Ag_DetalheEvento` |
| Novo compromisso (fora do PRD, ver E10-01) | `Ag_NovoCompromisso` |

### Casa ([`screens/casa/`](screens/casa/))

| Estado | Arquivo |
| --- | --- |
| Padrão | `Cs_Padrao` |
| Carregando | `Cs_Carregando` |
| Sem dispositivos | `Cs_SemDispositivos` |
| Muitos dispositivos | `Cs_MuitosDispositivos` |
| Hub offline | `Cs_HubOffline` |
| Cena ativa | `Cs_CenaAtiva` |
| Comando falhou | `Cs_ComandoFalhou` |
| Confirmar desligar tudo | `Cs_ConfirmarDesligar` |
| Detalhe do ar-condicionado | `Cs_DetalheAr` |
| Detalhe da tomada | `Cs_DetalheTomada` |
| Adicionar dispositivo | `Cs_AdicionarDispositivo` |

### PC ([`screens/pc/`](screens/pc/))

| Estado | Arquivo |
| --- | --- |
| Padrão | `Pc_Padrao` |
| Carregando | `Pc_Carregando` |
| Sem dados | `Pc_SemDados` |
| Ocioso | `Pc_Ocioso` |
| Atenção | `Pc_Atencao` |
| Crítico | `Pc_Critico` |
| Desligado | `Pc_Desligado` |
| Ligando | `Pc_Ligando` |
| Visão completa (métricas extras, ver E14-05) | `Pc_VisaoCompleta` |

### Fotos ([`screens/fotos/`](screens/fotos/))

| Estado | Arquivo |
| --- | --- |
| Padrão | `Ft_Padrao` |
| Carregando | `Ft_Carregando` |
| Sem conexão | `Ft_SemConexao` |
| Sem fotos | `Ft_SemFotos` |
| Primeira foto | `Ft_PrimeiraFoto` |
| Erro na foto | `Ft_ErroFoto` |
| Pausado | `Ft_Pausado` |
| Foto vertical | `Ft_Vertical` |
| Tela cheia | `Ft_TelaCheia` |
| Descanso (tela de descanso) | `Ft_Descanso` |
| Galeria | `Ft_Galeria` |
| Álbuns (fora do PRD, ver E15-03) | `Ft_Albuns` |
| Ajustes | `Ft_Ajustes` |

## Fora desta cópia

Ficam só no projeto de design, para não inflar o repositório (cerca de 1,4 MB de peças pequenas). Se uma tarefa precisar de uma delas, copie o arquivo para a pasta da aba no PR dessa tarefa.

| Prefixo | O que é | Quantidade |
| --- | --- | --- |
| `Inicio_Seu_*` | Cartão Seu dia (agora, normal, vazio, dia todo, fim, muitos, erro, loading, aniversários) | 12 |
| `Inicio_Clima_*` | Cartão Clima (sol, parcial, nublado, chuva, tempestade, neblina, calor, noite, noite com chuva, loading, sem dados) | 11 |
| `Inicio_Spotify_*` | Cartão Spotify (tocando, pausada, aleatório, repetir 1, faixa longa, dispositivo, nada, desconectado, loading) | 9 |
| `Inicio_Casa_*` | Cartão Sua casa (ligada, desligada, cena, vários, vazio, offline, falhou, pendente, loading) | 9 |
| `Inicio_Tarefas_*` | Cartão Tarefas (normal, muitas, tudo feito, vazio, erro, loading) | 6 |
| `Ag_cal_*`, `Ag_dia_*`, `Ag_tk_*` | Calendário (7), linha do dia (13), tarefas (8) da Agenda | 28 |
| `Cs_sc_*`, `Cs_dv_*`, `Cs_dt_*` | Cenas (7), dispositivos (17) e detalhes (7) da Casa | 31 |
| `Pc_m_*`, `Pc_x_*`, `Pc_al_*` | Métricas de CPU, GPU e RAM (11), métricas extras (5), alerta de temperatura (5) | 21 |
| `Ft_ft_*`, `Ft_lg_*` | Barra de filtros (4), legenda e miniaturas (5) | 9 |
| `OpcaoA`, `OpcaoB`, `OpcaoC`, `OpcaoAzul`, `OpcaoConfig` | Direções visuais exploradas e descartadas | 5 |
| `Tablet*`, `Main`, `Piece-csh6` | Rascunhos iniciais de tablet | 9 |

O conteúdo desses cartões e variações já está descrito em DS_07 a DS_11 (cartões) e DS_12 (regras).

## Pontos de atenção

- **Dados do design:** os textos de exemplo são sintéticos (compromissos genéricos, nomes como Ana, Carlos e Marina). Três detalhes parecem vir do setup real da mantenedora e foram mantidos por serem marcadores de design, mas devem ser trocados por dados de configuração na implementação: a saudação "Rayanne", o rótulo "Casa da Ray" e a cidade "Belo Horizonte"; e os nomes de hardware do PC (Core i5-13420H, RTX 4050 Laptop). Nenhum e-mail, endereço, IP, token ou foto real foi encontrado.
- **Telas fora do escopo do PRD:** criar compromisso, álbuns de fotos e métricas extras do PC. Decisões em aberto nas tarefas E10-01, E15-03 e E14-05.
- **Estados ainda não desenhados:** alerta térmico no Início e "reconectando" (a E2-06 propôs um, em [`components.md`](components.md); espera a validação da mantenedora).
- **Temas:** `AzulConfig` mostra Azul, Floresta e Noite em Aparência e um modo noite automático; os tokens são do Azul, e as cores dos outros dois foram tiradas das miniaturas (E5-04, ver [`theme.md`](theme.md)).
- **Alvos de toque:** o design usa botões de 36 a 52 px; o CONTRIBUTING pede 56 px. Detalhes em [`tokens.md`](tokens.md).
- Não há tela de login no design: a E3-04 propôs uma (`apps/web/src/auth/LoginScreen.tsx`), com os componentes e tokens existentes. A aparência espera a validação da mantenedora.
