import { useId } from 'react';
import { formatDate, type CalendarEvent } from '@hd/shared';
import { ConnectionsLink } from '../../../accounts/index.js';
import { cx } from '../../../components/cx.js';
import { EmptyState, Eyebrow, Icon, PillButton, Skeleton } from '../../../components/index.js';
import { useNow } from '../../use-now.js';
import { CardShell } from '../CardShell.js';
import type { AccountProblem } from '../google-account.js';
import { OutdatedLine } from '../OutdatedLine.js';
import { SkeletonRows } from '../SkeletonRows.js';
import type { CardProps } from '../types.js';
import { buildDay, rowNote, rowTime, tomorrowTime, type Day, type TimedEntry } from './day.js';
import { EventRow } from './EventRow.js';
import { Highlight, NothingLeft } from './Highlight.js';
import type { SeuDiaData } from './seu-dia-state.js';

/** All-day events drawn as a banner; the others are the first rows of the list. */
const MAX_BANNERS = 2;
/** Rows of tomorrow, like the birthdays of the design, whose place they take. */
const MAX_TOMORROW = 2;

const ACCOUNT: Record<AccountProblem, { title: string; description: string; link: string }> = {
  not_configured: {
    title: 'Google não configurado',
    description: 'Faltam as credenciais do Google no servidor.',
    link: 'Ver conexões',
  },
  disconnected: {
    title: 'Conecte a sua conta Google',
    description: 'Os compromissos vêm do Google Agenda.',
    link: 'Conectar conta',
  },
  needs_reauth: {
    title: 'Google desconectado',
    description: 'Conecte a conta de novo para ver os compromissos.',
    link: 'Reconectar conta',
  },
};

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function counterOf(day: Day): string {
  if (day.total === 0) return 'Livre';
  if (!day.highlight && day.past > 0) return count(day.past, 'concluído', 'concluídos');
  return count(day.total, 'evento', 'eventos');
}

/** Seu dia (DS_07): what goes on now or comes next, the rest of today, and tomorrow. Read only. */
export function SeuDiaCard({ status, data, onRetry, className }: CardProps<SeuDiaData>) {
  const clock = useNow();
  const now = data?.now ?? clock;
  const agenda = status === 'ready' ? data?.agenda : undefined;
  const day = agenda && buildDay(agenda.events, now);
  const warned =
    agenda?.partial === true || data?.outdatedSince !== undefined || data?.reconnect === true;
  const connect = status === 'empty' ? data?.connect : undefined;
  const account = connect && ACCOUNT[connect];

  const content = day ? (
    <>
      <OutdatedLine
        since={data?.outdatedSince}
        undated="Agenda desatualizada"
        reconnect={data?.reconnect}
        note={agenda.partial ? 'Algum calendário não foi lido.' : undefined}
        now={now}
      />
      {day.total === 0 ? (
        <FreeDay day={day} partial={agenda.partial} />
      ) : (
        <BusyDay day={day} now={now} warned={warned} />
      )}
    </>
  ) : (
    <EmptyState
      icon="calendar"
      title={account?.title ?? 'Dia livre'}
      description={account?.description ?? 'Nenhum compromisso hoje. Aproveite para descansar.'}
      action={
        account ? (
          <ConnectionsLink primary={connect !== 'not_configured'}>{account.link}</ConnectionsLink>
        ) : undefined
      }
    />
  );

  return (
    <CardShell
      title="Seu dia"
      icon="calendar"
      padding="card"
      status={day?.total === 0 ? 'empty' : status}
      counter={day ? counterOf(day) : status === 'error' || connect ? '—' : 'Livre'}
      className={cx('flex-1', className)}
      empty={{ content }}
      error={{ content: <Failure onRetry={onRetry} /> }}
      skeleton={<Loading />}
    >
      {content}
    </CardShell>
  );
}

function BusyDay({ day, now, warned }: { day: Day; now: number; warned: boolean }) {
  const { allDay, highlight, rows, tomorrow } = day;
  const todayId = useId();
  // A warning takes the place of a banner, and any of them the place of a row of tomorrow: in a low
  // window the list of today still needs some height.
  const banners = warned ? 1 : MAX_BANNERS;
  const listed = allDay.slice(banners);
  const next = highlight ? undefined : tomorrow[0];
  const alsoTomorrow = tomorrow.filter((e) => e !== next);

  return (
    <>
      {allDay.length > 0 ? <AllDay events={allDay.slice(0, banners)} /> : null}
      {highlight ? (
        <Highlight entry={highlight} now={now} />
      ) : (
        <NothingLeft over={day.past > 0} next={next} />
      )}
      {highlight || rows.length + listed.length > 0 ? (
        <Eyebrow as="h3" id={todayId} className="mt-4 shrink-0">
          Hoje, {formatDate(now)}
        </Eyebrow>
      ) : null}
      {rows.length + listed.length > 0 ? (
        <ul
          aria-labelledby={todayId}
          // The keyboard reaches it when it scrolls. The ring is inside: the mask clips the rest.
          className="scroll-fade focus-visible:outline-text-accent m-0 flex min-h-0 flex-1 list-none flex-col gap-14 overflow-y-auto p-0 pr-8 pb-26 -outline-offset-2 [scrollbar-color:var(--color-white-a25)_transparent] [scrollbar-width:thin] focus-visible:outline-2"
        >
          {listed.map((event) => (
            <EventRow
              key={event.id}
              time="dia todo"
              title={event.title}
              calendar={event.calendar}
              detail={details(event)}
            />
          ))}
          {rows.map((entry) => (
            <TodayRow key={entry.event.id} entry={entry} now={now} />
          ))}
        </ul>
      ) : (
        <p className="text-caption text-text-secondary m-0 min-h-0 flex-1">
          {highlight ? 'Mais nada hoje depois deste.' : null}
        </p>
      )}
      {/* With nothing left today, the highlight already tells about tomorrow. */}
      {highlight || alsoTomorrow.length > 0 ? (
        <TomorrowList
          title={highlight ? 'Amanhã' : 'Mais amanhã'}
          items={alsoTomorrow}
          max={warned || allDay.length > 1 ? 1 : MAX_TOMORROW}
        />
      ) : null}
    </>
  );
}

function FreeDay({ day, partial }: { day: Day; partial: boolean }) {
  return (
    <>
      <EmptyState
        icon="calendar"
        title="Dia livre"
        description={
          partial
            ? 'Nenhum compromisso hoje nos calendários que foram lidos.'
            : 'Nenhum compromisso hoje. Aproveite para descansar.'
        }
      />
      <TomorrowList title="Amanhã" items={day.tomorrow} />
    </>
  );
}

/** "Trabalho · Sala 2": the name of the calendar says what the colour of the bar says. */
const details = ({ calendar, location }: CalendarEvent, note?: string) =>
  [note, calendar.name, location].filter(Boolean).join(' · ');

function TodayRow({ entry, now }: { entry: TimedEntry; now: number }) {
  const past = entry.phase === 'past';
  return (
    <EventRow
      time={rowTime(entry, now)}
      title={entry.event.title}
      calendar={entry.event.calendar}
      detail={details(entry.event, rowNote(entry, now))}
      past={past}
      mark={
        past ? (
          <span className="shrink-0 pt-2">
            <Icon name="check" size={14} strokeWidth="2.6" className="text-success-icon" />
            <span className="sr-only">Concluído</span>
          </span>
        ) : undefined
      }
    />
  );
}

function AllDay({ events }: { events: CalendarEvent[] }) {
  return (
    <ul aria-label="Dia todo" className="m-0 flex shrink-0 list-none flex-col gap-6 p-0">
      {events.map((event) => (
        <li
          key={event.id}
          className="bg-warn-fill border-warn-border rounded-tile text-body flex items-center gap-10 border px-14 py-10"
        >
          <Icon name="star" className="text-warn-icon shrink-0" />
          <span className="min-w-0 truncate">
            <b className="font-semibold">Dia todo</b> · {event.title}
          </span>
        </li>
      ))}
    </ul>
  );
}

type TomorrowListProps = { title: string; items: Day['tomorrow']; max?: number };

function TomorrowList({ title, items, max = MAX_TOMORROW }: TomorrowListProps) {
  const id = useId();
  const more = items.length - max;
  return (
    <div className="border-white-a10 flex shrink-0 flex-col gap-10 border-t pt-14">
      <Eyebrow as="h3" id={id}>
        {title}
      </Eyebrow>
      {items.length === 0 ? (
        <p className="text-body m-0">Nenhum compromisso.</p>
      ) : (
        <ul aria-labelledby={id} className="m-0 flex list-none flex-col gap-10 p-0">
          {items.slice(0, max).map((item) => (
            <EventRow
              key={item.event.id}
              time={tomorrowTime(item)}
              title={item.event.title}
              calendar={item.event.calendar}
            />
          ))}
        </ul>
      )}
      {more > 0 ? (
        <p className="text-caption text-text-secondary m-0">
          Mais {count(more, 'compromisso', 'compromissos')}
        </p>
      ) : null}
    </div>
  );
}

function Failure({ onRetry }: { onRetry?: (() => void) | undefined }) {
  return (
    <div
      role="status"
      className="flex flex-1 flex-col items-center justify-center gap-10 text-center"
    >
      <Icon name="wifi-off" size={38} strokeWidth="1.8" className="text-text-secondary" />
      <h3 className="text-title-state-xl m-0">Agenda desconectada</h3>
      <p className="text-body-state text-text-secondary m-0 max-w-260">
        Não foi possível sincronizar com o Google Agenda.
      </p>
      {onRetry ? (
        <PillButton variant="primary" icon="refresh" onClick={onRetry} className="mt-4">
          Reconectar
        </PillButton>
      ) : null}
    </div>
  );
}

function Loading() {
  return (
    <>
      <Skeleton height={96} radius={22} />
      <Skeleton width={140} height={11} />
      <SkeletonRows className="gap-14">
        {[0, 1, 2].map((row) => (
          <div key={row} className="flex w-full shrink-0 gap-14">
            <Skeleton width={44} height={16} />
            <Skeleton width={3} height={38} radius={2} />
            <div className="flex flex-1 flex-col gap-6">
              <Skeleton width="65%" height={16} />
              <Skeleton width="40%" height={12} />
            </div>
          </div>
        ))}
      </SkeletonRows>
      <Skeleton height={44} radius={12} />
    </>
  );
}
