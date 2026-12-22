import { Eyebrow, Icon } from '../../../components/index.js';
import {
  countdown,
  progress,
  timeRange,
  tomorrowTime,
  type TimedEntry,
  type Tomorrow,
} from './day.js';

/** What goes on now, with how much already went by, or what comes next (DS_07, "hero"). */
export function Highlight({ entry, now }: { entry: TimedEntry; now: number }) {
  const { title, location } = entry.event;
  return (
    <div className="bg-hero rounded-hero text-text-on-accent flex shrink-0 flex-col gap-4 px-18 py-16">
      <Eyebrow tone="hero">{countdown(entry, now)}</Eyebrow>
      <h3 className="text-hero-title m-0 mt-2 line-clamp-2 wrap-anywhere">{title}</h3>
      <p className="text-body m-0 truncate tabular-nums">
        {timeRange(entry, now)}
        {location ? ` · ${location}` : null}
      </p>
      {entry.phase === 'now' ? (
        // The same as "termina em 20 min", for the eyes only.
        <div aria-hidden="true" className="rounded-bar bg-white-a28 mt-8 h-4">
          <div
            data-slot="progress"
            className="rounded-bar bg-text-on-accent h-full"
            style={{ width: `${Math.round(progress(entry, now) * 100)}%` }}
          />
        </div>
      ) : null}
    </div>
  );
}

/** Nothing else has a time today: says so and points to tomorrow. */
export function NothingLeft({ over, next }: { over: boolean; next: Tomorrow | undefined }) {
  return (
    <div className="rounded-hero bg-white-a06 border-white-a12 flex shrink-0 items-center gap-14 border px-18 py-16">
      <Icon name="moon" size={28} strokeWidth="1.8" className="text-text-accent shrink-0" />
      <div className="min-w-0">
        <Eyebrow tone="quiet">
          {over ? 'Nada mais por hoje' : 'Nenhum horário marcado hoje'}
        </Eyebrow>
        <h3 className="text-subtitle-strong m-0 mt-3 line-clamp-2 wrap-anywhere">
          {next ? `Amanhã, ${tomorrowTime(next)} · ${next.event.title}` : 'Amanhã está livre'}
        </h3>
      </div>
    </div>
  );
}
