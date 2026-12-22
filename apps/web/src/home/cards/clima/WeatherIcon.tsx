import type { WeatherLook } from '@hd/shared';
import type { ReactNode } from 'react';

// Drawings of DS_08, in a 24x24 box, with the weather-* tokens. Snow is not in the design: it is
// the cloud of the rain with flakes in place of the drops.
const DROPS = 'stroke-weather-drop';
const DRAWINGS: Record<WeatherLook, ReactNode> = {
  clear: (
    <>
      <circle cx="12" cy="12" r="4.5" className="fill-weather-sun" />
      <path
        d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"
        className="stroke-weather-sun"
      />
    </>
  ),
  heat: (
    <>
      <circle cx="12" cy="12" r="5" className="fill-weather-sun-hot" />
      <path
        d="M12 1.5v2.5M12 20v2.5M1.5 12H4M20 12h2.5M4.6 4.6l1.8 1.8M17.6 17.6l1.8 1.8M4.6 19.4l1.8-1.8M17.6 6.4l1.8-1.8"
        strokeWidth="2"
        className="stroke-weather-sun-hot"
      />
    </>
  ),
  partly_cloudy: (
    <>
      <circle cx="9" cy="9" r="3.8" className="fill-weather-sun" />
      <path
        d="M7.5 20h10a3.6 3.6 0 0 0 .3-7.2 5 5 0 0 0-9.5 1.4A2.9 2.9 0 0 0 7.5 20z"
        className="fill-text-on-accent"
      />
    </>
  ),
  cloudy: (
    <path
      d="M6.5 19h11a4 4 0 0 0 .3-8 5.6 5.6 0 0 0-10.7 1.6A3.2 3.2 0 0 0 6.5 19z"
      className="fill-weather-cloud"
    />
  ),
  rain: (
    <>
      <path
        d="M6.5 15h11a3.5 3.5 0 0 0 .3-7 5 5 0 0 0-9.4 1.4A3 3 0 0 0 6.5 15z"
        className="fill-weather-cloud-2"
      />
      <path d="M8 17.5l-1 3M12 17.5l-1 3M16 17.5l-1 3" className={DROPS} />
    </>
  ),
  snow: (
    <>
      <path
        d="M6.5 15h11a3.5 3.5 0 0 0 .3-7 5 5 0 0 0-9.4 1.4A3 3 0 0 0 6.5 15z"
        className="fill-weather-cloud-2"
      />
      <path
        d="M7.5 18.2v.01M12 18.2v.01M16.5 18.2v.01M9.7 21.2v.01M14.3 21.2v.01"
        strokeWidth="2.2"
        className="stroke-weather-fog-2"
      />
    </>
  ),
  storm: (
    <>
      <path
        d="M6.5 14h11a3.5 3.5 0 0 0 .3-7 5 5 0 0 0-9.4 1.4A3 3 0 0 0 6.5 14z"
        className="fill-weather-cloud-storm"
      />
      <path d="M12.8 12.5l-3 5h3l-1.2 4.5 4.2-6.2h-3z" className="fill-weather-bolt" />
    </>
  ),
  fog: (
    <>
      <path
        d="M6.5 11h11a3.5 3.5 0 0 0 .3-7 5 5 0 0 0-9.4 1.4A3 3 0 0 0 6.5 11z"
        opacity=".8"
        className="fill-weather-fog-1"
      />
      <path d="M4 14.5h16M6 18h12M8 21.5h8" className="stroke-weather-fog-2" />
    </>
  ),
  night: (
    <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" className="fill-weather-moon" />
  ),
  night_rain: (
    <>
      <path d="M9 3.5a4 4 0 1 0 4.5 5A3.3 3.3 0 0 1 9 3.5z" className="fill-weather-moon" />
      <path
        d="M6.5 16h11a3.5 3.5 0 0 0 .3-7 5 5 0 0 0-9.4 1.4A3 3 0 0 0 6.5 16z"
        className="fill-weather-night-cloud"
      />
      <path d="M8 18.5l-1 2.5M12 18.5l-1 2.5M16 18.5l-1 2.5" className={DROPS} />
    </>
  ),
};

// The sun, the hot sun and the moon have a halo at the main size.
const HALOS: Partial<Record<WeatherLook, string>> = {
  clear: 'fill-weather-sun',
  heat: 'fill-weather-sun-hot',
  night: 'fill-weather-moon',
};

type WeatherIconProps = {
  look: WeatherLook;
  // "main" is 60 px (38 inside the halo); "hour" is 22 px.
  size: 'main' | 'hour';
};

/** Decorative: the condition is always written next to it, on screen or for the screen reader. */
export function WeatherIcon({ look, size }: WeatherIconProps) {
  const px = size === 'main' ? 60 : 22;
  const halo = size === 'main' ? HALOS[look] : undefined;
  const common = {
    fill: 'none',
    strokeWidth: 1.8,
    strokeLinecap: 'round',
    'aria-hidden': true,
    focusable: false,
  } as const;
  if (!halo) {
    return (
      <svg width={px} height={px} viewBox="0 0 24 24" className="shrink-0" {...common}>
        {DRAWINGS[look]}
      </svg>
    );
  }
  return (
    <svg width={px} height={px} viewBox="0 0 64 64" className="shrink-0" {...common}>
      <circle cx="32" cy="32" r="28" opacity=".16" className={halo} />
      <circle cx="32" cy="32" r="20" opacity=".2" className={halo} />
      <svg x="13" y="13" width="38" height="38" viewBox="0 0 24 24">
        {DRAWINGS[look]}
      </svg>
    </svg>
  );
}
