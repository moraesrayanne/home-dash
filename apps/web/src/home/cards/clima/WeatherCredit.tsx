import type { MouseEvent, ReactNode } from 'react';
import { FOCUS_RING, TOUCH_TARGET, cx } from '../../../components/cx.js';
import { useNotify } from '../../../notices/index.js';

/**
 * A panel on the wall has no way back from another site, so a touch never follows the link. The
 * main pointer of the device is checked too: a pen, or the double tap of a screen reader, does
 * not always say that it is a touch.
 */
function isTouch({ nativeEvent }: MouseEvent): boolean {
  const { pointerType } = nativeEvent as PointerEvent;
  if (pointerType === 'touch' || pointerType === 'pen') return true;
  return window.matchMedia?.('(pointer: coarse)').matches ?? false;
}

type Source = { href: string; name: string; notice: string };

const OPEN_METEO: Source = {
  href: 'https://open-meteo.com/',
  name: 'Open-Meteo.com',
  notice: 'Clima: dados de Open-Meteo.com (CC BY 4.0).',
};
const OPEN_STREET_MAP: Source = {
  href: 'https://www.openstreetmap.org/copyright',
  name: 'OpenStreetMap',
  notice: 'Nome da cidade: dados do OpenStreetMap (ODbL), openstreetmap.org/copyright.',
};

function CreditLink({ source, prefix }: { source: Source; prefix?: ReactNode }) {
  const notify = useNotify();
  return (
    <a
      href={source.href}
      target="_blank"
      rel="noreferrer"
      onClick={(event) => {
        if (!isTouch(event)) return;
        event.preventDefault();
        notify({ level: 'info', text: source.notice });
      }}
      className={cx('rounded-bar no-underline hover:underline', TOUCH_TARGET, FOCUS_RING)}
    >
      {prefix} {source.name}
    </a>
  );
}

type Props = {
  simulated: boolean;
  /** The card shows the name of the city, which comes from OpenStreetMap. */
  named: boolean;
};

/**
 * Credit that the licenses of the data ask for (CC BY 4.0 and ODbL): real links, next to the data.
 * Invented data is from nobody, so there is nobody to credit.
 */
export function WeatherCredit({ simulated, named }: Props) {
  if (simulated) {
    return <span className="text-meta-sm text-text-on-accent shrink-0">Dados simulados</span>;
  }
  return (
    <p className="text-meta-sm text-text-on-accent m-0 flex shrink-0 gap-4">
      {/* With two sources the word gives its room to the name of the city. */}
      <CreditLink
        source={OPEN_METEO}
        prefix={<span className={cx(named && 'sr-only')}>Dados:</span>}
      />
      {named ? (
        <>
          <span aria-hidden="true">·</span>
          <CreditLink
            source={OPEN_STREET_MAP}
            prefix={<span className="sr-only">Nome da cidade:</span>}
          />
        </>
      ) : null}
    </p>
  );
}
