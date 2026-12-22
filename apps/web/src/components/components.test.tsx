import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { expectNoA11yViolations } from '../test/axe.js';
import {
  BigNumber,
  Chip,
  EmptyState,
  Eyebrow,
  GlassCard,
  Icon,
  IconButton,
  InlineAlert,
  PillButton,
  Skeleton,
  Slider,
  Spinner,
  Toggle,
} from './index.js';

// A 56 px hit area is a CSS pseudo-element, which jsdom does not lay out: the tests check that
// the class is there, and the real size is checked in the browser at 1280x800.
const HIT_AREA = 'before:h-(--touch-target)';

describe('GlassCard', () => {
  it('renders as a named region and has no violations', async () => {
    const { container } = render(
      <GlassCard as="section" aria-labelledby="t">
        <h2 id="t">Seu dia</h2>
      </GlassCard>,
    );
    expect(screen.getByRole('region', { name: 'Seu dia' })).toBeInTheDocument();
    await expectNoA11yViolations(container);
  });

  it('announces the loading state with aria-busy', () => {
    render(
      <GlassCard busy>
        <Skeleton />
      </GlassCard>,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Carregando');
    expect(screen.getByRole('status').parentElement).toHaveAttribute('aria-busy', 'true');
  });

  it('is not busy by default', () => {
    const { container } = render(<GlassCard>x</GlassCard>);
    expect(container.firstElementChild).not.toHaveAttribute('aria-busy');
  });
});

describe('PillButton', () => {
  it('has a name, is focusable, clickable and has the 56 px hit area', async () => {
    const onClick = vi.fn();
    const { container } = render(
      <PillButton icon="plus" variant="primary" onClick={onClick}>
        Nova tarefa
      </PillButton>,
    );
    const button = screen.getByRole('button', { name: 'Nova tarefa' });
    button.focus();
    expect(button).toHaveFocus();
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledOnce();
    expect(button.className).toContain(HIT_AREA);
    expect(button.className).toContain('focus-visible:outline-2');
    await expectNoA11yViolations(container);
  });

  it('is a plain button by default, never a submit', () => {
    render(<PillButton>Ver concluídas</PillButton>);
    expect(screen.getByRole('button')).toHaveAttribute('type', 'button');
  });

  it('does not click when disabled', () => {
    const onClick = vi.fn();
    render(
      <PillButton disabled onClick={onClick}>
        Reconectar
      </PillButton>,
    );
    fireEvent.click(screen.getByRole('button'));
    expect(onClick).not.toHaveBeenCalled();
    expect(screen.getByRole('button')).toBeDisabled();
  });

  it('blocks clicks and says it is busy while loading, keeping the text', () => {
    const onClick = vi.fn();
    render(
      <PillButton loading onClick={onClick}>
        Reconectar
      </PillButton>,
    );
    const button = screen.getByRole('button', { name: 'Reconectar (carregando)' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });
});

describe('IconButton', () => {
  it('is named by its label, has the 56 px hit area and no violations', async () => {
    const onClick = vi.fn();
    const { container } = render(
      <IconButton label="Nova tarefa" onClick={onClick}>
        <Icon name="plus" />
      </IconButton>,
    );
    const button = screen.getByRole('button', { name: 'Nova tarefa' });
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledOnce();
    expect(button.className).toContain(HIT_AREA);
    await expectNoA11yViolations(container);
  });

  it('exposes the favorite state with aria-pressed', () => {
    const { rerender } = render(
      <IconButton label="Favoritar" tone="star" pressed={false}>
        <Icon name="star" />
      </IconButton>,
    );
    expect(screen.getByRole('button', { name: 'Favoritar' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    rerender(
      <IconButton label="Favoritar" tone="star" pressed>
        <Icon name="star" filled />
      </IconButton>,
    );
    expect(screen.getByRole('button', { name: 'Favoritar' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('is disabled', () => {
    render(
      <IconButton label="Próxima" disabled>
        <Icon name="check" />
      </IconButton>,
    );
    expect(screen.getByRole('button', { name: 'Próxima' })).toBeDisabled();
  });
});

describe('Toggle', () => {
  it('is a switch named by its label that reports the new value', async () => {
    const onCheckedChange = vi.fn();
    const { container } = render(
      <Toggle label="Luz da sala" checked={false} onCheckedChange={onCheckedChange} />,
    );
    const toggle = screen.getByRole('switch', { name: 'Luz da sala' });
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    toggle.focus();
    expect(toggle).toHaveFocus();
    fireEvent.click(toggle);
    expect(onCheckedChange).toHaveBeenCalledWith(true);
    expect(toggle.className).toContain(HIT_AREA);
    await expectNoA11yViolations(container);
  });

  it('reflects checked and turns it off on click', () => {
    const onCheckedChange = vi.fn();
    render(<Toggle label="Luz" checked onCheckedChange={onCheckedChange} size="sm" />);
    expect(screen.getByRole('switch')).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(screen.getByRole('switch'));
    expect(onCheckedChange).toHaveBeenCalledWith(false);
  });

  it('ignores clicks while pending and says it is busy', () => {
    const onCheckedChange = vi.fn();
    render(<Toggle label="Luz" checked={false} pending onCheckedChange={onCheckedChange} />);
    const toggle = screen.getByRole('switch');
    expect(toggle).toHaveAttribute('aria-busy', 'true');
    expect(toggle).toHaveAccessibleDescription('Enviando');
    fireEvent.click(toggle);
    expect(onCheckedChange).not.toHaveBeenCalled();
  });

  it('ignores clicks when disabled', () => {
    const onCheckedChange = vi.fn();
    render(<Toggle label="Luz" checked={false} disabled onCheckedChange={onCheckedChange} />);
    fireEvent.click(screen.getByRole('switch'));
    expect(onCheckedChange).not.toHaveBeenCalled();
  });
});

describe('Slider', () => {
  it('is a slider with name, value and range, and reports changes', async () => {
    const onValueChange = vi.fn();
    const { container } = render(
      <Slider label="Brilho" value={60} valueText="60 por cento" onValueChange={onValueChange} />,
    );
    const slider = screen.getByRole('slider', { name: 'Brilho' });
    expect(slider).toHaveValue('60');
    expect(slider).toHaveAttribute('aria-valuetext', '60 por cento');
    fireEvent.change(slider, { target: { value: '80' } });
    expect(onValueChange).toHaveBeenCalledWith(80);
    await expectNoA11yViolations(container);
  });

  it('draws the fill from the value, clamped to the range', () => {
    const { rerender } = render(<Slider label="Brilho" value={25} onValueChange={() => {}} />);
    expect(screen.getByRole('slider').style.getPropertyValue('--hd-fill')).toBe('25%');
    rerender(<Slider label="Brilho" value={500} max={100} onValueChange={() => {}} />);
    expect(screen.getByRole('slider').style.getPropertyValue('--hd-fill')).toBe('100%');
  });

  it('is disabled', () => {
    render(<Slider label="Brilho" value={0} disabled onValueChange={() => {}} />);
    expect(screen.getByRole('slider')).toBeDisabled();
  });
});

describe('Chip', () => {
  it('shows the text in every tone, with a dot or an icon that is hidden from readers', async () => {
    const { container } = render(
      <div>
        <Chip>3 ligadas</Chip>
        <Chip tone="danger" icon="wifi-off">
          Offline
        </Chip>
        <Chip tone="warn">Cena · Relaxar</Chip>
        <Chip tone="success">Tudo certo</Chip>
      </div>,
    );
    for (const text of ['3 ligadas', 'Offline', 'Cena · Relaxar', 'Tudo certo']) {
      expect(screen.getByText(text)).toBeInTheDocument();
    }
    expect(container.querySelectorAll('svg[aria-hidden="true"]')).toHaveLength(1);
    await expectNoA11yViolations(container);
  });
});

describe('Icon, Eyebrow, Spinner, Skeleton', () => {
  it('hides the icon from assistive technology', () => {
    const { container } = render(<Icon name="calendar" />);
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });

  it('fills a filled icon', () => {
    const { container } = render(<Icon name="star" filled />);
    expect(container.querySelector('svg')).toHaveAttribute('fill', 'currentColor');
  });

  it('renders an eyebrow in both tones', () => {
    render(
      <>
        <Eyebrow>Aniversários</Eyebrow>
        <Eyebrow tone="hero">A seguir</Eyebrow>
      </>,
    );
    expect(screen.getByText('Aniversários')).toHaveClass('uppercase', 'text-eyebrow');
    expect(screen.getByText('A seguir')).toHaveClass('text-eyebrow-hero');
  });

  it('names a standalone spinner and hides a decorative one', async () => {
    const { container, rerender } = render(<Spinner label="Carregando agenda" />);
    expect(screen.getByRole('status')).toHaveTextContent('Carregando agenda');
    await expectNoA11yViolations(container);
    rerender(<Spinner />);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('draws a skeleton of the given size, hidden from readers', async () => {
    const { container } = render(<Skeleton width={120} height={22} radius={22} />);
    const skeleton = container.firstElementChild as HTMLElement;
    expect(skeleton).toHaveAttribute('aria-hidden', 'true');
    expect(skeleton).toHaveStyle({ width: '120px', height: '22px', borderRadius: '22px' });
    await expectNoA11yViolations(container);
  });
});

describe('EmptyState', () => {
  it('has an icon, a heading, a description and an action', async () => {
    const { container } = render(
      <EmptyState
        title="Dia livre"
        description="Nenhum compromisso hoje."
        action={<PillButton>Ver amanhã</PillButton>}
      />,
    );
    expect(screen.getByRole('heading', { name: 'Dia livre' })).toBeInTheDocument();
    expect(screen.getByText('Nenhum compromisso hoje.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ver amanhã' })).toBeInTheDocument();
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    await expectNoA11yViolations(container);
  });

  it('works with only a title', () => {
    render(<EmptyState title="Nada por aqui" headingAs="p" />);
    expect(screen.getByText('Nada por aqui')).toBeInTheDocument();
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
  });
});

describe('InlineAlert', () => {
  it('announces a failure politely, with icon, title, description and a retry action', async () => {
    const onRetry = vi.fn();
    const { container } = render(
      <InlineAlert
        title="Agenda desconectada"
        description="Última sincronização às 08:50."
        action={<PillButton onClick={onRetry}>Reconectar</PillButton>}
      />,
    );
    const alert = screen.getByRole('status');
    expect(alert).toHaveTextContent('Agenda desconectada');
    expect(alert).toHaveTextContent('Última sincronização às 08:50.');
    fireEvent.click(screen.getByRole('button', { name: 'Reconectar' }));
    expect(onRetry).toHaveBeenCalledOnce();
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    await expectNoA11yViolations(container);
  });

  it('has a warning tone', async () => {
    const { container } = render(<InlineAlert tone="warn" title="Dia todo · Feriado municipal" />);
    expect(screen.getByRole('status')).toHaveTextContent('Dia todo · Feriado municipal');
    await expectNoA11yViolations(container);
  });
});

describe('BigNumber', () => {
  it('shows the value with its unit', async () => {
    const { container } = render(<BigNumber value={24} unit="°C" />);
    expect(container).toHaveTextContent('24°C');
    await expectNoA11yViolations(container);
  });

  it('keeps the unit visible and says there is no reading when the value is missing', () => {
    const { container } = render(<BigNumber value={null} unit="%" size="compact" />);
    expect(container).toHaveTextContent('—');
    expect(container).toHaveTextContent('sem leitura');
    expect(screen.getByText('%')).toBeVisible();
  });
});
