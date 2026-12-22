import { formatDate, formatTime, formatWeekday, getGreeting } from '@hd/shared';
import { useNow } from './use-now.js';

type HomeHeaderProps = {
  // Name shown after the greeting. Provisional: it will come from the panel settings (E1-09);
  // until then nothing is hard-coded and the greeting has no name.
  name?: string;
};

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Greeting (the h1 of the Início) and date, on the left of the header (DS_05, AzulInicio). */
export function GreetingBlock({ name }: HomeHeaderProps) {
  const now = useNow();
  const greeting = getGreeting(now);
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <h1 className="text-heading-greeting text-text-primary m-0">
        {name ? `${greeting}, ${name}.` : `${greeting}.`}
      </h1>
      <p className="text-body text-text-secondary m-0">
        {capitalize(formatWeekday(now))}, {formatDate(now, { year: true })}
      </p>
    </div>
  );
}

/** Large clock, on the right of the header. No aria-live: it must not be announced every minute. */
export function ClockBlock() {
  const now = useNow();
  return (
    <time
      dateTime={new Date(now).toISOString()}
      className="text-display-clock text-text-primary block tabular-nums"
    >
      {formatTime(now)}
    </time>
  );
}
