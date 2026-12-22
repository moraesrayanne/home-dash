import { cx } from './cx.js';

type SkeletonProps = {
  // Number is px; string is any CSS size ("65%").
  width?: number | string;
  height?: number | string;
  // Corner radius in px; the design varies it by element (2 to 26), 8 is the default.
  radius?: number;
  className?: string;
};

// Loading placeholder: gradient white-a06 to a16 sliding for 1.6 s. Decorative: the card that
// holds the skeletons announces the loading (GlassCard busy).
export function Skeleton({ width = '100%', height = 16, radius = 8, className }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={cx('bg-skeleton animate-skeleton shrink-0', className)}
      style={{ width, height, borderRadius: radius }}
    />
  );
}
