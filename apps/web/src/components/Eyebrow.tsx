import type { HTMLAttributes } from 'react';
import { cx } from './cx.js';

type EyebrowProps = HTMLAttributes<HTMLElement> & {
  as?: 'p' | 'span' | 'div';
  // "hero" is the white label over the blue event card.
  tone?: 'default' | 'hero';
};

// Section label: small, uppercase, wide tracking (DS_03 eyebrow).
export function Eyebrow({ as: Tag = 'p', tone = 'default', className, ...rest }: EyebrowProps) {
  return (
    <Tag
      className={cx(
        'm-0 uppercase',
        tone === 'hero'
          ? 'text-eyebrow-hero text-text-on-accent'
          : 'text-eyebrow text-text-secondary',
        className,
      )}
      {...rest}
    />
  );
}
