import type { MouseEvent } from 'react';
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

/**
 * Credit that the license of the data asks for (CC BY 4.0): a real link, next to the data.
 * Invented data is not from Open-Meteo, so there is nobody to credit.
 */
export function WeatherCredit({ simulated }: { simulated: boolean }) {
  const notify = useNotify();
  if (simulated) {
    return <span className="text-meta-sm text-text-on-accent shrink-0">Dados simulados</span>;
  }
  return (
    <a
      href="https://open-meteo.com/"
      target="_blank"
      rel="noreferrer"
      onClick={(event) => {
        if (!isTouch(event)) return;
        event.preventDefault();
        notify({
          level: 'info',
          text: 'Clima: dados de Open-Meteo.com (CC BY 4.0).',
        });
      }}
      className={cx(
        'text-meta-sm text-text-on-accent shrink-0 rounded-bar no-underline hover:underline',
        TOUCH_TARGET,
        FOCUS_RING,
      )}
    >
      Dados: Open-Meteo.com
    </a>
  );
}
