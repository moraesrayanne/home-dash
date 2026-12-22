import type { HTMLAttributes } from 'react';
import { cx } from './cx.js';

type EyebrowProps = HTMLAttributes<HTMLElement> & {
  as?: 'p' | 'span' | 'div' | 'h3';
  // "hero" is the white label over the blue event card; "quiet" is the same on the plain one.
  tone?: 'default' | 'hero' | 'quiet';
};

// Section label: small, uppercase, wide tracking (DS_03 eyebrow).
export function Eyebrow({ as: Tag = 'p', tone = 'default', className, ...rest }: EyebrowProps) {
  return (
    <Tag
      className={cx(
        'm-0 uppercase',
        tone === 'default' ? 'text-eyebrow' : 'text-eyebrow-hero',
        tone === 'hero' ? 'text-text-on-accent' : 'text-text-secondary',
        className,
      )}
      {...rest}
    />
  );
}
