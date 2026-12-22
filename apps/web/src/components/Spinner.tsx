import { cx } from './cx.js';

type SpinnerProps = {
  size?: number;
  // Name for a spinner that stands alone. Inside a button or toggle leave it out: the control
  // says in its own text that it is busy.
  label?: string;
  className?: string;
};

// 24 px ring: track white-a20, arc accent, 3 px (DS_06). With reduced motion the global rule
// stops the animation, leaving the arc still; the label then becomes visible next to it, because
// a still arc alone does not tell that something is loading.
export function Spinner({ size = 24, label, className }: SpinnerProps) {
  const ring = cx(
    'border-white-a20 border-t-accent animate-spinner box-border rounded-circle',
    size < 20 ? 'border-2' : 'border-3',
    className,
  );
  const box = { width: size, height: size };
  return label === undefined ? (
    <span aria-hidden="true" className={cx('inline-block shrink-0', ring)} style={box} />
  ) : (
    <span role="status" className="inline-flex shrink-0 items-center gap-8">
      <span aria-hidden="true" className={ring} style={box} />
      <span className="text-caption text-text-secondary sr-only motion-reduce:not-sr-only">
        {label}
      </span>
    </span>
  );
}
