import { SettingsSchema, type AppearanceSettings } from '@hd/shared';
import { useLayoutEffect, useMemo } from 'react';
import { useNow } from '../home/use-now.js';
import { latestState, useOptionalWsState } from '../ws/index.js';
import { activeTheme } from './active-theme.js';

/** Read by `public/theme.js` too, before the first paint. */
export const THEME_KEY = 'hd.theme';

const OnlyAppearance = SettingsSchema.pick({ appearance: true });

/** The saved appearance, or `undefined` while the server has not said. New object at each change. */
export function useAppearance(): AppearanceSettings | undefined {
  const messages = useOptionalWsState()?.messages;
  const settings = latestState(messages ?? {}, 'settings.updated', 'settings');
  return useMemo(() => OnlyAppearance.safeParse(settings).data?.appearance, [settings]);
}

/**
 * Puts the theme on the page, and changes it when it is saved on any device or when the hour comes.
 * Until the server says which one it is, the last one of this device stays.
 */
export function ThemeSync() {
  const appearance = useAppearance();
  const now = useNow();
  const theme = appearance && activeTheme(appearance, now);
  useLayoutEffect(() => {
    if (!theme) return;
    document.documentElement.dataset['theme'] = theme;
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // Without storage only the first paint after a reload is in the default theme.
    }
  }, [theme]);
  return null;
}
