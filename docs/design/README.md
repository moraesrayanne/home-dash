# Design

> [!NOTE]
> A cópia dos arquivos `.dc.html` para esta pasta é a tarefa **E0-11**. Até lá, o design vive no projeto do Claude Design (`https://claude.ai/artifact/GTGn1jExsvaH711fcvCGaj`, título "Central Inteligente: Telas HOME e Tablet"), que sessões locais leem pelo conector de artefatos.

## Mapa do projeto (219 arquivos, 8 páginas)

| Página | O que tem | Prefixo dos arquivos |
| --- | --- | --- |
| Início | Design system (DS_01 a DS_12: visão, cores, tipografia, espaçamento, layout, componentes, regras), telas completas (`InicioFull_*`) e cartões: Seu dia (12 variações), Clima (11), Spotify (10), Casa (9), Tarefas (8) | `DS_*`, `InicioFull_*`, `Inicio_*` |
| Agenda | Telas completas, calendário (7 variações), linha do dia (13), tarefas (8) | `Ag_*`, `Ag_cal_*`, `Ag_dia_*`, `Ag_tk_*` |
| Casa | Telas completas, cenas (7), dispositivos (17), detalhes (7) | `Cs_*`, `Cs_sc_*`, `Cs_dv_*`, `Cs_dt_*` |
| PC | Telas completas, métricas CPU, GPU e memória (11), métricas extras (5), alerta de temperatura (5) | `Pc_*`, `Pc_m_*`, `Pc_x_*`, `Pc_al_*` |
| Fotos | Telas completas, barra de filtros (4), legenda, miniaturas e controles (5) | `Ft_*`, `Ft_ft_*`, `Ft_lg_*` |
| Azul | As seis telas principais numa direção visual azul | `Azul*` |
| Opções / Rascunho | Direções exploradas e telas de tablet iniciais | `Opcao*`, `Tablet*`, `Main` |

## Pontos de atenção

- O PRD diz que a direção visual final ainda não foi aprovada; as telas `Azul*` são as mais completas. **Confirmar com a mantenedora** (E0-11).
- Estados ainda não desenhados: alerta térmico e "reconectando".
- O design traz telas fora do escopo do PRD (criar compromisso, álbuns de fotos, métricas extras do PC): decisões em aberto nas tarefas E10-01, E15-03 e E14-05.
- Não há tela de login: a E3-04 propõe uma.
