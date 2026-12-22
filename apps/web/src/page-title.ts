import { useEffect } from 'react';

const APP_NAME = 'Central Inteligente';

/**
 * Title of the page while the calling screen is shown: "Agenda · Central Inteligente". Not a
 * `<title>` element: React would add a second one, and browsers use the first (index.html).
 */
export function usePageTitle(screen: string): void {
  useEffect(() => {
    document.title = `${screen} · ${APP_NAME}`;
  }, [screen]);
}
