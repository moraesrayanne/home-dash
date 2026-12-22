import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from './cx.js';

type GlassCardProps = Omit<HTMLAttributes<HTMLElement>, 'children'> & {
  as?: 'div' | 'section' | 'article';
  // Loading state: tells assistive technology the card is being filled, and announces it.
  busy?: boolean;
  // Hidden while the skeletons move, visible with reduced motion (still blocks alone look like an
  // empty card). `null` when the card shows its own loading text.
  busyLabel?: string | null;
  // The padding of a card is 22 px; "none" is for cards that manage their own (a photo).
  padding?: 'card' | 'none';
  children?: ReactNode;
};

// Glass card (DS_06): glass background, 1px border, radius 28, padding 22, no shadow.
// Give a section a name with aria-labelledby (its heading) so it is a landmark region.
export function GlassCard({
  as: Tag = 'div',
  busy = false,
  busyLabel = 'Carregando',
  padding = 'card',
  className,
  children,
  ...rest
}: GlassCardProps) {
  return (
    <Tag
      aria-busy={busy || undefined}
      className={cx(
        'bg-glass rounded-card border-white-a12 text-text-primary box-border flex min-w-0 flex-col border',
        padding === 'card' && 'p-22',
        className,
      )}
      {...rest}
    >
      {busy && busyLabel !== null ? (
        <span
          role="status"
          className="text-caption-state text-text-secondary sr-only motion-reduce:not-sr-only"
        >
          {busyLabel}
        </span>
      ) : null}
      {children}
    </Tag>
  );
}
