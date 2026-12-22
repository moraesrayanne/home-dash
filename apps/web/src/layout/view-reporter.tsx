import { createContext, useContext, useEffect } from 'react';
import type { View } from './views.js';

// Called whenever the current screen changes (including the first one).
// E2-03 provides the WebSocket client here, which sends `view.changed` to the server.
export type ViewReporter = (view: View) => void;

const noop: ViewReporter = () => undefined;

export const ViewReporterContext = createContext<ViewReporter>(noop);

export function useReportView(view: View): void {
  const report = useContext(ViewReporterContext);
  useEffect(() => {
    report(view);
  }, [report, view]);
}
