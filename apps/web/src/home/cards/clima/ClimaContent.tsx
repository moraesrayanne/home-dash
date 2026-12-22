import { formatNumber, weatherLook } from '@hd/shared';
import type { CSSProperties } from 'react';
import { GlassCard, Icon } from '../../../components/index.js';
import { cx } from '../../../components/cx.js';
import { useNow } from '../../use-now.js';
import type { HomeMode } from '../types.js';
import type { ClimaData } from './clima-state.js';
import { conditionLabel, isOutdated, rainChance, readingTime, upcomingHours } from './forecast.js';
import { PinIcon } from './PinIcon.js';
import { WeatherCredit } from './WeatherCredit.js';
import { WeatherIcon } from './WeatherIcon.js';

const degrees = (value: number) => `${formatNumber(value)}°`;

type Props = { data: ClimaData; mode?: HomeMode | undefined; className?: string | undefined };

// The weather itself (DS_08). It draws its own frame, not `CardShell`: the first line stands for
// the place, with no visible title, and the glass changes with the condition.
export function ClimaContent({ data, mode, className }: Props) {
  const { weather, placeName, stale, simulated } = data;
  const now = useNow();
  const { current, today } = weather;
  const look = weatherLook(current);
  const outdated = isOutdated(weather, stale, now);
  const hours = upcomingHours(weather, outdated, now);
  const chance = rainChance(weather, now);

  return (
    <GlassCard
      as="section"
      aria-label="Clima"
      padding="none"
      data-status="ready"
      data-look={look}
      data-mode={mode}
      style={{ '--weather-bg': `var(--weather-bg-${look})` } as CSSProperties}
      className={cx('weather-glass justify-between px-22 pt-20 pb-16', className)}
    >
      <div className="flex items-center justify-between gap-12">
        <h2 className="text-body-lg-strong m-0 flex min-w-0 items-center gap-6">
          <PinIcon />
          <span className="sr-only">Clima: </span>
          <span className="truncate">{placeName ?? 'Sua localização'}</span>
        </h2>
        <WeatherCredit simulated={simulated} named={placeName !== undefined} />
      </div>

      <div className="flex items-start justify-between">
        <div>
          <p className="text-display-temp m-0">{degrees(current.temperatureC)}</p>
          <p className="text-body-lg-medium m-0 mt-6">{conditionLabel(current)}</p>
          {outdated ? (
            <p className="text-meta-sm text-warn m-0 mt-4 flex items-center gap-4 tabular-nums">
              <Icon name="alert" size={14} className="shrink-0" />
              {readingTime(weather.updatedAt, now)}
            </p>
          ) : null}
        </div>
        <div className="flex flex-col items-end gap-7">
          <WeatherIcon look={look} size="main" />
          <p className="text-body text-white-a90 m-0 flex gap-12 tabular-nums">
            <span>
              Máx <b className="text-text-on-accent font-semibold">{degrees(today.maxC)}</b>
            </span>
            <span>
              Mín <b className="text-text-on-accent font-semibold">{degrees(today.minC)}</b>
            </span>
          </p>
          <p className="text-caption text-white-a85 m-0 flex gap-12 tabular-nums">
            {chance === null ? null : <span>Chuva {formatNumber(chance, { unit: '%' })}</span>}
            <span>Umidade {formatNumber(current.humidity, { unit: '%' })}</span>
          </p>
        </div>
      </div>

      {hours.length > 0 ? (
        <ul
          aria-label="Próximas horas"
          className="border-white-a20 m-0 grid list-none grid-cols-6 border-t p-0 pt-12"
        >
          {hours.map((hour) => (
            <li key={hour.time} className="flex flex-col items-center gap-6">
              <span className="text-hour-label text-white-a88">{hour.label}</span>
              <WeatherIcon look={hour.look} size="hour" />
              <span className="sr-only">{hour.condition}</span>
              <span className="text-value-hour tabular-nums">{degrees(hour.temperatureC)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="border-white-a20 text-caption text-white-a85 m-0 border-t pt-12">
          Sem previsão para as próximas horas.
        </p>
      )}
    </GlassCard>
  );
}
