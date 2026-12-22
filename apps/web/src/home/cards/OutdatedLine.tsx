import { formatDate, formatTime } from '@hd/shared';
import { ConnectionsLink } from '../../accounts/index.js';
import { cx } from '../../components/cx.js';
import { Icon } from '../../components/index.js';
import { useNow } from '../use-now.js';

/** "Atualizado às 08:10", in the time of the panel. */
export function outdatedText(since: number, now: number): string {
  const day = formatDate(since, { year: true });
  if (day === formatDate(now, { year: true })) return `Atualizado às ${formatTime(since)}`;
  return `Atualizado em ${formatDate(since)}, ${formatTime(since)}`;
}

type Props = {
  /** When the data is from; `null` when the server does not say, `undefined` when it is not old. */
  since: number | null | undefined;
  /** What to say when the server does not say since when. */
  undated: string;
  /** The account needs to be connected again: shows the way to it. */
  reconnect?: boolean | undefined;
  /** Another warning about the same data. */
  note?: string | undefined;
  now?: number | undefined;
  /** Class of the line when it has the button, which needs room for its touch target. */
  withButtonClassName?: string;
};

/** The data may be old: since when, and the way to the accounts when that is what it takes. */
export function OutdatedLine({
  since,
  undated,
  reconnect,
  note,
  now: given,
  withButtonClassName,
}: Props) {
  const clock = useNow();
  const old =
    since === undefined && !reconnect
      ? undefined
      : typeof since === 'number'
        ? outdatedText(since, given ?? clock)
        : undated;
  const parts = [old, note].filter((part) => part !== undefined);
  if (parts.length === 0) return null;
  const text = (
    <div className="text-meta-sm text-warn flex min-w-0 items-start gap-4 tabular-nums">
      <Icon name="alert" size={14} className="mt-1 shrink-0" />
      <div className="min-w-0">
        {parts.map((part) => (
          <p key={part} className="m-0">
            {part}
          </p>
        ))}
      </div>
    </div>
  );
  if (!reconnect) return text;
  return (
    <div
      className={cx(
        'flex min-h-36 shrink-0 items-center justify-between gap-12',
        withButtonClassName,
      )}
    >
      {text}
      <ConnectionsLink>Reconectar conta</ConnectionsLink>
    </div>
  );
}
