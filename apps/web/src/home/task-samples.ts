import type { Task } from '@hd/shared';
import type { CardState, TarefasData } from './cards/index.js';

const HOUR_MS = 3_600_000;

// Invented tasks, with the length of the ones in DS_11, to put the card side by side with it.
const OPEN = [
  'Lembrar a vizinha de guardar a encomenda no carro',
  'Comprar uma mangueira de gás para o fogão',
  'Responder o e-mail do cliente sobre o orçamento',
  'Pagar a conta de luz do apartamento',
  'Marcar a limpeza semestral no dentista',
  'Lavar a roupa de cama e estender na varanda',
  'Enviar o relatório semanal para o time de design',
  'Escolher o presente e combinar o almoço de domingo',
  'Regar as plantas da varanda e do escritório',
];
const DONE = [
  'Beber água e alongar um pouco',
  'Separar os documentos para a declaração do imposto',
  'Fazer backup do PC antes de atualizar o sistema',
];

export function taskSample(open: number, done: number): Task[] {
  return [
    ...OPEN.slice(0, open).map((title, i) => ({ id: `open-${i}`, title, done: false })),
    ...DONE.slice(0, done).map((title, i) => ({ id: `done-${i}`, title, done: true })),
  ];
}

const ready = (data: Partial<TarefasData>): CardState<TarefasData> => ({
  status: 'ready',
  data: { tasks: taskSample(2, 1), ...data },
});
const empty = (connect: NonNullable<TarefasData['connect']>): CardState<TarefasData> => ({
  status: 'empty',
  data: { tasks: [], connect },
});

/** `/?estado=tarefas-<nome>`, in development. */
export const TAREFAS_SAMPLES: Partial<Record<string, (now: number) => CardState<TarefasData>>> = {
  normal: () => ready({}),
  muitas: () => ready({ tasks: taskSample(9, 3) }),
  'texto-longo': () =>
    ready({
      tasks: [
        {
          id: 'long',
          title: `${OPEN.slice(0, 3).join(', ')} e ${'muito'.repeat(12)}`,
          done: false,
        },
        ...taskSample(1, 1),
      ],
    }),
  desfazer: () => ready({ tasks: taskSample(2, 2), undo: taskSample(0, 2)[1]! }),
  'tudo-feito': () => ready({ tasks: taskSample(0, 3) }),
  vazio: () => ({ status: 'empty' }),
  erro: () => ({ status: 'error' }),
  carregando: () => ({ status: 'loading' }),
  antigo: (now) => ready({ outdatedSince: now - 3 * HOUR_MS }),
  reconectar: (now) => ready({ outdatedSince: now - 3 * HOUR_MS, reconnect: true }),
  desconectado: () => empty('disconnected'),
  'sem-acesso': () => empty('needs_reauth'),
  'nao-configurado': () => empty('not_configured'),
};
