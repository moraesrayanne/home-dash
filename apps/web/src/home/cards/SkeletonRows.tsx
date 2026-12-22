import type { ReactNode } from 'react';
import { cx } from '../../components/cx.js';

/**
 * Takes the free height of a loading card and shows only the rows that fit whole. A row that does
 * not fit wraps to a second column, outside the card, instead of being cut in half at the bottom.
 * Every row must have the full width.
 */
export function SkeletonRows({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cx('flex min-h-0 flex-1 flex-col flex-wrap overflow-hidden', className)}>
      {children}
    </div>
  );
}
