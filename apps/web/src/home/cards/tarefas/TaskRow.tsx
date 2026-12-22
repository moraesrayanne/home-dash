import type { Task } from '@hd/shared';
import { cx } from '../../../components/cx.js';

type Props = { task: Task; onToggle: (id: string, done: boolean) => void };

/**
 * One task (DS_11). The whole row is the checkbox and is 56 px tall, the touch target of the
 * project; the design draws it with 46, which it calls a minimum.
 */
export function TaskRow({ task: { id, title, done }, onToggle }: Props) {
  return (
    <li>
      <button
        type="button"
        role="checkbox"
        aria-checked={done}
        data-task={id}
        onClick={() => onToggle(id, !done)}
        // The ring is drawn inside: the list clips what goes out of it.
        className="rounded-checkbox text-text-primary focus-visible:outline-text-accent flex min-h-(--touch-target) w-full cursor-pointer items-center gap-12 border-0 bg-transparent px-8 py-5 text-left -outline-offset-2 focus-visible:outline-2 active:opacity-85"
      >
        {done ? <CheckedBox /> : <span aria-hidden="true" className={BOX} />}
        <span
          className={cx(
            'text-task-text min-w-0 wrap-anywhere',
            // Not the opacity of the design (.6), which takes the text below 4.5:1.
            done && 'text-text-secondary line-through',
          )}
        >
          {title}
        </span>
      </button>
    </li>
  );
}

// The border is `white-a60`, not the `white-a28` of the design: it is what shows the control, and
// needs 3:1, like the border of a text field (docs/quality.md).
const BOX = 'rounded-checkbox border-white-a60 box-border size-24 shrink-0 border-2';

function CheckedBox() {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="shrink-0 opacity-60"
    >
      <rect x="1" y="1" width="22" height="22" rx="8" className="fill-accent-blue" />
      <path
        d="M7 12.5l3.5 3.5 6.5-7"
        className="stroke-text-on-accent"
        strokeWidth="2.6"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
