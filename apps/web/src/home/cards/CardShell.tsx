import { useId, type ReactNode } from 'react';
import {
  EmptyState,
  GlassCard,
  Icon,
  InlineAlert,
  PillButton,
  type IconName,
} from '../../components/index.js';
import { cx } from '../../components/cx.js';
import type { CardCopy, CardStatus } from './types.js';

type CardShellProps = {
  // Card name: it is the heading of the section, so the card is a named region.
  title: string;
  icon?: IconName | undefined;
  // Small text at the right of the title ("3 eventos", "1 / 4"). Hidden while loading.
  counter?: string | undefined;
  status: CardStatus;
  // Placeholder drawn while loading (decorative; the header says "Carregando").
  skeleton: ReactNode;
  // The empty state of the design, or the card's own content when it has a question to ask.
  empty: (CardCopy & { icon?: IconName | undefined; action?: ReactNode }) | { content: ReactNode };
  // The discreet notice, or the card's own drawing of the failure.
  error: CardCopy | { content: ReactNode };
  // What will be here, for a card that is not built yet (`soon`).
  soon?: string;
  onRetry?: (() => void) | undefined;
  retryLabel?: string;
  // Content of the `ready` state.
  children?: ReactNode;
  // "card" is 22 on all sides (Seu dia); "tight" is 20 22 (the other four, DS_05).
  padding?: 'card' | 'tight';
  className?: string | undefined;
};

// The frame of an Início card (DS_05, DS_07 to DS_11): glass card, header row and a body that
// shows the skeleton, the empty state, a discreet failure notice or the content. A failure
// stays inside its card; the other cards and the screen keep working.
export function CardShell({
  title,
  icon,
  counter,
  status,
  skeleton,
  empty,
  error,
  soon,
  onRetry,
  retryLabel = 'Tentar de novo',
  children,
  padding = 'tight',
  className,
}: CardShellProps) {
  const headingId = useId();
  const loading = status === 'loading';

  return (
    <GlassCard
      as="section"
      aria-labelledby={headingId}
      busy={loading}
      busyLabel={null}
      padding="none"
      data-status={status}
      className={cx('min-h-0 gap-14', padding === 'card' ? 'p-22' : 'px-22 py-20', className)}
    >
      <header className="flex h-28 shrink-0 items-center gap-12">
        {icon ? <Icon name={icon} size={22} className="text-text-accent" /> : null}
        <h2
          id={headingId}
          className="text-title-card text-text-primary m-0 min-w-0 flex-1 truncate"
        >
          {title}
        </h2>
        {loading ? (
          // In the place of the counter: visible with reduced motion, when the skeletons are still.
          <span
            role="status"
            className="text-caption-state text-text-secondary sr-only shrink-0 motion-reduce:not-sr-only"
          >
            Carregando
          </span>
        ) : counter ? (
          <span className="text-caption-state text-text-secondary shrink-0 tabular-nums">
            {counter}
          </span>
        ) : null}
      </header>
      <div className="flex min-h-0 flex-1 flex-col gap-14">
        {status === 'loading' ? skeleton : null}
        {status !== 'empty' ? null : 'content' in empty ? (
          empty.content
        ) : (
          <EmptyState
            title={empty.title}
            {...(empty.icon ? { icon: empty.icon } : {})}
            {...(empty.description ? { description: empty.description } : {})}
            {...(empty.action ? { action: empty.action } : {})}
            headingAs="h3"
          />
        )}
        {status === 'soon' ? (
          <EmptyState
            icon="clock"
            title="Em breve"
            {...(soon ? { description: soon } : {})}
            headingAs="h3"
          />
        ) : null}
        {status !== 'error' ? null : 'content' in error ? (
          error.content
        ) : (
          <InlineAlert
            title={error.title}
            {...(error.description ? { description: error.description } : {})}
            {...(onRetry
              ? {
                  action: (
                    <PillButton icon="refresh" onClick={onRetry} className="shrink-0">
                      {retryLabel}
                    </PillButton>
                  ),
                }
              : {})}
          />
        )}
        {status === 'ready' ? children : null}
      </div>
    </GlassCard>
  );
}
