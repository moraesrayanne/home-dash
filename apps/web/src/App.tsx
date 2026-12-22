import { RouterProvider } from '@tanstack/react-router';
import { useState } from 'react';
import { ViewReporterContext, type ViewReporter } from './layout/view-reporter.js';
import { createAppRouter } from './router.js';

type AppProps = {
  router?: ReturnType<typeof createAppRouter>;
  // Receives the current screen on every change; E2-03 wires it to `view.changed`.
  onViewChange?: ViewReporter;
};

export function App({ router: given, onViewChange }: AppProps) {
  const [router] = useState(() => given ?? createAppRouter());
  const content = <RouterProvider router={router} />;
  return onViewChange ? (
    <ViewReporterContext.Provider value={onViewChange}>{content}</ViewReporterContext.Provider>
  ) : (
    content
  );
}
