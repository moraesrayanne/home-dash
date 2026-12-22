import type { GoogleStatus } from '@hd/shared';
import { useMemo } from 'react';
import { useOptionalWsState } from '../ws/index.js';
import { googleStatusOf } from './google-status.js';

/** State of the Google account, or `undefined` while the server has not said. */
export function useGoogleStatus(): GoogleStatus | undefined {
  const messages = useOptionalWsState()?.messages;
  return useMemo(() => googleStatusOf(messages ?? {}), [messages]);
}
