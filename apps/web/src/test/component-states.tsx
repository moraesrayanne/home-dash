import type { ReactNode } from 'react';
import type * as components from '../components/index.js';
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
} from '../components/index.js';

const noop = () => undefined;

// Every base component in each of its states. The type requires an entry per component exported
// by components/index.ts, so a new one does not compile until its states are listed here.
export const COMPONENT_STATES: Record<keyof typeof components, Record<string, ReactNode>> = {
  BigNumber: {
    display: <BigNumber value={24} unit="°C" />,
    compact: <BigNumber value={62} unit="%" size="compact" />,
    'no reading': <BigNumber value={null} unit="%" />,
  },
  Chip: {
    neutral: <Chip>3 ligadas</Chip>,
    danger: (
      <Chip tone="danger" icon="wifi-off">
        Offline
      </Chip>
    ),
    warn: <Chip tone="warn">Cena Relaxar</Chip>,
    success: <Chip tone="success">Tudo certo</Chip>,
  },
  EmptyState: {
    'title only': <EmptyState title="Nada por aqui" />,
    complete: (
      <EmptyState
        title="Dia livre"
        description="Nenhum compromisso hoje."
        action={<PillButton>Ver amanhã</PillButton>}
      />
    ),
  },
  Eyebrow: {
    default: <Eyebrow>Aniversários</Eyebrow>,
    hero: (
      <div className="bg-hero p-16">
        <Eyebrow tone="hero">A seguir</Eyebrow>
      </div>
    ),
  },
  GlassCard: {
    normal: <GlassCard>Conteúdo</GlassCard>,
    busy: (
      <GlassCard busy>
        <Skeleton />
      </GlassCard>
    ),
  },
  Icon: {
    outline: <Icon name="calendar" />,
    filled: <Icon name="star" filled />,
  },
  IconButton: {
    plain: (
      <IconButton label="Próxima">
        <Icon name="check" />
      </IconButton>
    ),
    'small tile': (
      <IconButton label="Nova tarefa" variant="tile" size="small">
        <Icon name="plus" />
      </IconButton>
    ),
    'not pressed': (
      <IconButton label="Favoritar" tone="star" pressed={false}>
        <Icon name="star" />
      </IconButton>
    ),
    pressed: (
      <IconButton label="Favoritar" tone="star" pressed>
        <Icon name="star" filled />
      </IconButton>
    ),
    disabled: (
      <IconButton label="Próxima" disabled>
        <Icon name="check" />
      </IconButton>
    ),
  },
  InlineAlert: {
    danger: (
      <InlineAlert
        title="Agenda desconectada"
        description="Última sincronização às 08:50."
        action={<PillButton>Reconectar</PillButton>}
      />
    ),
    warn: <InlineAlert tone="warn" title="Feriado municipal" description="Dia todo" />,
  },
  PillButton: {
    secondary: <PillButton icon="refresh">Tentar de novo</PillButton>,
    primary: (
      <PillButton variant="primary" icon="plus">
        Nova tarefa
      </PillButton>
    ),
    'short text': <PillButton>Ok</PillButton>,
    disabled: <PillButton disabled>Reconectar</PillButton>,
    loading: <PillButton loading>Reconectar</PillButton>,
    'primary loading': (
      <PillButton variant="primary" loading>
        Salvar
      </PillButton>
    ),
  },
  Skeleton: { default: <Skeleton width={120} /> },
  Slider: {
    normal: <Slider label="Brilho" value={60} valueText="60 por cento" onValueChange={noop} />,
    disabled: <Slider label="Brilho" value={0} disabled onValueChange={noop} />,
  },
  Spinner: {
    'with label': <Spinner label="Carregando agenda" />,
    decorative: <Spinner />,
  },
  Toggle: {
    off: <Toggle label="Luz da sala" checked={false} onCheckedChange={noop} />,
    on: <Toggle label="Luz da sala" checked onCheckedChange={noop} />,
    small: <Toggle label="Luz da sala" size="sm" checked onCheckedChange={noop} />,
    pending: <Toggle label="Luz da sala" checked={false} pending onCheckedChange={noop} />,
    disabled: <Toggle label="Luz da sala" checked={false} disabled onCheckedChange={noop} />,
  },
};
