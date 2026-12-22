import type { CalendarEvent, EventCalendar } from '@hd/shared';
import type { CardState, SeuDiaData } from './cards/index.js';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

// Invented events, with the texts of DS_07, on the day it shows: 14 December. The card also uses
// the time of the design, 09:15, so it can be put side by side with it at any hour.
const TODAY = 14;
export const at = (hour: number, minute = 0, day = TODAY) =>
  Date.UTC(2026, 11, day, hour + 3, minute);

const WORK: EventCalendar = { name: 'Trabalho', color: '#8fb8e8' };
const HEALTH: EventCalendar = { name: 'Saúde', color: '#f0b35f' };
const PERSONAL: EventCalendar = { name: 'Pessoal', color: '#6fd3c2' };
const FAMILY: EventCalendar = { name: 'Família', color: '#f29bc4' };
/** Dark colours of Google Calendar, which the bar has to lighten. */
const DARK: EventCalendar = { name: 'Estudos', color: '#3f51b5' };
const BLACK: EventCalendar = { name: 'Condomínio', color: '#000000' };

export function timed(
  title: string,
  start: number,
  minutes: number,
  calendar = WORK,
  location?: string,
): CalendarEvent {
  return {
    id: `${title}-${start}`,
    title,
    ...(location ? { location } : {}),
    calendar,
    allDay: false,
    start: new Date(start).toISOString(),
    end: new Date(start + minutes * MINUTE_MS).toISOString(),
  };
}
export function wholeDays(title: string, from: number, days = 1, calendar = FAMILY): CalendarEvent {
  const date = (day: number) => new Date(Date.UTC(2026, 11, day)).toISOString().slice(0, 10);
  return {
    id: `${title}-${from}`,
    title,
    calendar,
    allDay: true,
    start: date(from),
    end: date(from + days),
  };
}

const PROJECT = timed('Alinhamento de projeto', at(10), 60, WORK, 'Google Meet');
const DOCTOR = timed('Consulta médica', at(14, 30), 45, HEALTH, 'Presencial');
const TRAINING = timed('Hora de treinar', at(19), 60, PERSONAL, 'Academia');
const TOMORROW = timed('Reunião semanal', at(9, 0, 15), 60, WORK, 'Sala 2');
const HOLIDAY = wholeDays('Feriado municipal', TODAY);
const DAY = [PROJECT, DOCTOR, TRAINING, TOMORROW];
const BUSY = [
  PROJECT,
  timed('Almoço com cliente', at(11, 30), 60, WORK, 'Restaurante Vila'),
  timed('Revisão de código', at(12, 30), 60, WORK, 'Google Meet'),
  timed('Call com design', at(14), 30, WORK, 'Google Meet'),
  DOCTOR,
  timed('1:1 com Marcos', at(15, 30), 30),
  timed('Planejamento semanal', at(17), 60, WORK, 'Sala 2'),
  timed('Buscar encomenda', at(18), 30, PERSONAL, 'Correios'),
  TRAINING,
  timed('Jantar com a família', at(21), 90, FAMILY, 'Casa da mãe'),
  TOMORROW,
  timed('Aula de inglês', at(12, 0, 15), 60, DARK),
  timed('Dentista', at(16, 0, 15), 60, HEALTH),
  timed('Cinema', at(20, 0, 15), 120, PERSONAL),
];

const LONG = `Apresentação dos resultados do trimestre para a diretoria e as equipes de ${'produto'.repeat(9)}`;
const LONG_PLACE = 'Auditório do décimo segundo andar, prédio novo, entrada pela rua lateral';

const card = (
  events: CalendarEvent[],
  now = at(9, 15),
  more: Partial<SeuDiaData> & { partial?: boolean } = {},
): CardState<SeuDiaData> => {
  const { partial = false, ...data } = more;
  return { status: 'ready', data: { agenda: { events, partial }, now, ...data } };
};
const account = (connect: NonNullable<SeuDiaData['connect']>): CardState<SeuDiaData> => ({
  status: 'empty',
  data: { connect },
});

/** `/?estado=dia-<nome>`, in development. `dia-livre` and `dia-cheio` are whole screens. */
export const DIA_SAMPLES: Partial<Record<string, CardState<SeuDiaData>>> = {
  normal: card(DAY),
  agora: card(DAY, at(10, 40)),
  muitos: card(BUSY),
  'dia-todo': card([HOLIDAY, ...DAY]),
  'so-dia-todo': card([HOLIDAY, TOMORROW]),
  'varios-dia-todo': card([
    wholeDays('Viagem com a família', TODAY - 1, 4),
    HOLIDAY,
    wholeDays('Semana de provas', TODAY, 5, DARK),
    wholeDays('Rodízio do carro', TODAY, 1, PERSONAL),
    ...DAY,
  ]),
  fim: card(DAY, at(22, 40)),
  'fim-sem-amanha': card(DAY.slice(0, 3), at(22, 40)),
  vazio: card([TOMORROW]),
  sobrepostos: card(
    [
      timed('Plantão', at(22, 0, TODAY - 1), 14 * 60, HEALTH, 'Hospital'),
      timed('Oficina de design', at(9), 240, DARK, 'Sala 4'),
      PROJECT,
      timed('Entrevista', at(11), 60, BLACK, 'Google Meet'),
      timed('Call com design', at(11), 30, WORK),
      timed('Festa da empresa', at(21), 300, PERSONAL, 'Salão'),
      TOMORROW,
    ],
    at(10, 20),
  ),
  'texto-longo': card([
    wholeDays(LONG, TODAY),
    timed(LONG, at(10), 60, WORK, LONG_PLACE),
    timed(`${LONG} (parte 2)`, at(14), 60, HEALTH, LONG_PLACE),
    TRAINING,
    timed(LONG, at(9, 0, 15), 60),
  ]),
  parcial: card(DAY, at(9, 15), { partial: true }),
  'parcial-vazio': card([], at(9, 15), { partial: true }),
  antigo: card(DAY, at(9, 15), { outdatedSince: at(9, 15) - 3 * HOUR_MS }),
  // Everything that takes height at once.
  reconectar: card([HOLIDAY, ...BUSY], at(9, 15), {
    outdatedSince: at(9, 15) - 24 * HOUR_MS,
    reconnect: true,
    partial: true,
  }),
  desconectado: account('disconnected'),
  'sem-acesso': account('needs_reauth'),
  'nao-configurado': account('not_configured'),
  erro: { status: 'error' },
  carregando: { status: 'loading' },
};
