import type { ReactNode } from 'react';
import type { EventCalendar } from '@hd/shared';
import { cx } from '../../../components/cx.js';
import { barColor } from './event-color.js';

type Props = {
  time: string;
  title: string;
  calendar: EventCalendar;
  /** Second line. Without it the row has a single line, with the title cut if it is long. */
  detail?: ReactNode;
  /** Already ended. Not the opacity of the design (.5), which takes the text below 4.5:1. */
  past?: boolean;
  /** At the end of the row. */
  mark?: ReactNode;
};

/** One event (DS_07): time, bar in the colour of its calendar, name and details. */
export function EventRow({ time, title, calendar, detail, past, mark }: Props) {
  const compact = detail === undefined;
  return (
    <li className="flex shrink-0 gap-14">
      <span
        className={cx(
          'text-caption text-text-secondary w-44 shrink-0 whitespace-nowrap tabular-nums',
          !compact && 'pt-3',
        )}
      >
        {time}
      </span>
      <span
        aria-hidden="true"
        className="rounded-bar w-3 shrink-0"
        style={{ backgroundColor: barColor(calendar.color) }}
      />
      <div className={cx('min-w-0 flex-1', past && 'text-text-secondary')}>
        <p
          className={cx(
            'm-0',
            compact ? 'text-body-strong truncate' : 'text-event-name line-clamp-2 wrap-anywhere',
          )}
        >
          {title}
        </p>
        {compact ? null : (
          <p className="text-caption text-text-secondary m-0 mt-2 line-clamp-2 wrap-anywhere">
            {detail}
          </p>
        )}
      </div>
      {mark}
    </li>
  );
}
