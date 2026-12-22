import type { NoticeLevel } from '@hd/shared';
import { useEffect, useState } from 'react';
import { cx, FOCUS_RING } from '../components/cx.js';
import { Icon, type IconName } from '../components/Icon.js';
import { IconButton } from '../components/IconButton.js';
import type { Toast } from './queue.js';

const TONES: Record<NoticeLevel, { box: string; icon: string; name: IconName }> = {
  info: { box: 'border-white-a18', icon: 'text-info-icon', name: 'info' },
  success: { box: 'border-success-border-30', icon: 'text-success-icon', name: 'check' },
  warn: { box: 'border-warn-border', icon: 'text-warn-icon', name: 'alert' },
  error: { box: 'border-danger-border-30', icon: 'text-danger-icon', name: 'alert' },
};

/** True when the user asked the system for less motion; the toast then appears without sliding. */
function useReducedMotion(): boolean {
  const query = '(prefers-reduced-motion: reduce)';
  const read = () => typeof window.matchMedia === 'function' && window.matchMedia(query).matches;
  const [reduced, setReduced] = useState(read);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia(query);
    const onChange = () => setReduced(media.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);
  return reduced;
}

type ItemProps = { toast: Toast; reducedMotion: boolean; onDismiss: (id: number) => void };

function ToastItem({ toast, reducedMotion, onDismiss }: ItemProps) {
  const { id, level, text, durationMs } = toast;
  const tone = TONES[level];
  // The clock starts when the toast is drawn, so one that waited in the queue gets its full time.
  useEffect(() => {
    const timer = setTimeout(() => onDismiss(id), durationMs);
    return () => clearTimeout(timer);
  }, [id, durationMs, onDismiss]);

  return (
    <div
      data-level={level}
      className={cx(
        'bg-bg-bottom rounded-tile pointer-events-auto flex w-full items-center gap-12 border py-8 pr-8 pl-16',
        tone.box,
        !reducedMotion && 'animate-toast-in',
      )}
    >
      <Icon name={tone.name} size={20} className={cx('shrink-0', tone.icon)} />
      <p className="text-body-lg-strong text-text-primary m-0 min-w-0 flex-1">{text}</p>
      <IconButton
        label="Dispensar aviso"
        size="small"
        className={FOCUS_RING}
        onClick={() => onDismiss(id)}
      >
        <Icon name="close" size={18} />
      </IconButton>
    </div>
  );
}

type ViewportProps = { toasts: Toast[]; onDismiss: (id: number) => void };

/**
 * Toasts over the screen, centered at the top, below the header's clock line. Two live regions
 * stay mounted even when empty (a region created together with its text is often not read):
 * errors go to `role="alert"` (assertive), everything else to `role="status"` (polite).
 */
export function ToastViewport({ toasts, onDismiss }: ViewportProps) {
  const reducedMotion = useReducedMotion();
  const render = (list: Toast[]) =>
    list.map((toast) => (
      <ToastItem key={toast.id} toast={toast} reducedMotion={reducedMotion} onDismiss={onDismiss} />
    ));
  return (
    <div className="pointer-events-none fixed inset-x-0 top-20 z-50 flex flex-col items-center gap-8">
      <div className="flex w-560 max-w-full flex-col gap-8 px-16">
        <div role="status" className="flex flex-col gap-8">
          {render(toasts.filter((t) => t.level !== 'error'))}
        </div>
        <div role="alert" className="flex flex-col gap-8">
          {render(toasts.filter((t) => t.level === 'error'))}
        </div>
      </div>
    </div>
  );
}
