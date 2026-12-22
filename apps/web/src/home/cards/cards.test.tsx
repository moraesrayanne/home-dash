import { fireEvent, render, screen, within } from '@testing-library/react';

import { describe, expect, it, vi } from 'vitest';
import { expectNoA11yViolations } from '../../test/axe.js';
import { CasaCard, ClimaCard, SeuDiaCard, SpotifyCard, TarefasCard } from './index.js';
import type { CardProps, CardStatus } from './index.js';

type Case = {
  name: string;
  Card: (props: CardProps) => React.JSX.Element;
  title: string;
  counter: Partial<Record<CardStatus, string>>;
  empty: [title: string, description: string];
  error: [title: string, description: string];
  retry: string;
};

const CASES: Case[] = [
  {
    name: 'Seu dia',
    Card: SeuDiaCard,
    title: 'Seu dia',
    counter: { empty: 'Livre', error: '—' },
    empty: ['Dia livre', 'Nenhum compromisso hoje. Aproveite para descansar.'],
    error: ['Agenda desconectada', 'Não foi possível sincronizar com o Google Agenda.'],
    retry: 'Reconectar',
  },
  {
    name: 'Clima',
    Card: ClimaCard,
    title: 'Clima',
    counter: {},
    empty: ['Sem previsão', 'Ainda não há dados do clima.'],
    error: ['Clima indisponível', 'Sem conexão com o serviço de previsão.'],
    retry: 'Tentar de novo',
  },
  {
    name: 'Spotify',
    Card: SpotifyCard,
    title: 'Spotify',
    counter: {},
    empty: ['Nada tocando', 'Toque algo no Spotify do celular ou do PC e aparece aqui.'],
    error: [
      'Spotify desconectado',
      'A conta precisa ser conectada de novo para mostrar a música e os controles.',
    ],
    retry: 'Conectar conta',
  },
  {
    name: 'Sua casa',
    Card: CasaCard,
    title: 'Sua casa',
    counter: {},
    empty: ['Nenhum dispositivo', 'Adicione lâmpadas e tomadas para controlar a casa daqui.'],
    error: ['Casa indisponível', 'Não foi possível falar com os dispositivos agora.'],
    retry: 'Tentar reconectar',
  },
  {
    name: 'Tarefas',
    Card: TarefasCard,
    title: 'Para hoje',
    counter: { empty: '0 / 0', error: '— / —' },
    empty: ['Nenhuma tarefa para hoje', 'Adicione algo ou aproveite o dia livre.'],
    error: ['Não foi possível carregar', 'Suas tarefas continuam salvas.'],
    retry: 'Tentar de novo',
  },
];

describe.each(CASES)('card $name', (c) => {
  const region = () => screen.getByRole('region', { name: c.title });

  it('loading: skeleton, "Carregando" announced once and visible with reduced motion', async () => {
    const { container } = render(<c.Card status="loading" />);
    expect(region()).toHaveAttribute('aria-busy', 'true');
    const loading = within(region()).getByRole('status');
    expect(loading).toHaveTextContent('Carregando');
    expect(loading).toHaveClass('sr-only', 'motion-reduce:not-sr-only');
    expect(container.querySelectorAll('[aria-hidden="true"]').length).toBeGreaterThan(0);
    await expectNoA11yViolations(container);
  });

  it('empty: shows the empty state of the design', async () => {
    const { container } = render(<c.Card status="empty" />);
    expect(within(region()).getByRole('heading', { name: c.empty[0] })).toBeInTheDocument();
    expect(within(region()).getByText(c.empty[1])).toBeInTheDocument();
    if (c.counter.empty) expect(within(region()).getByText(c.counter.empty)).toBeInTheDocument();
    expect(region()).not.toHaveAttribute('aria-busy');
    await expectNoA11yViolations(container);
  });

  it('error: discreet notice inside the card, no retry button without a handler', async () => {
    const { container } = render(<c.Card status="error" />);
    const notice = within(region()).getByRole('status');
    expect(notice).toHaveTextContent(c.error[0]);
    expect(notice).toHaveTextContent(c.error[1]);
    expect(within(region()).queryByRole('button')).not.toBeInTheDocument();
    if (c.counter.error) expect(within(region()).getByText(c.counter.error)).toBeInTheDocument();
    await expectNoA11yViolations(container);
  });

  it('error: the retry button calls onRetry', async () => {
    const onRetry = vi.fn();
    render(<c.Card status="error" onRetry={onRetry} />);
    fireEvent.click(within(region()).getByRole('button', { name: c.retry }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('ready: shows the content area, with no skeleton, empty state or notice', async () => {
    const { container } = render(<c.Card status="ready" />);
    expect(within(region()).getByText('Conteúdo em construção.')).toBeInTheDocument();
    expect(within(region()).queryByRole('status')).not.toBeInTheDocument();
    expect(region()).toHaveAttribute('data-status', 'ready');
    await expectNoA11yViolations(container);
  });
});
