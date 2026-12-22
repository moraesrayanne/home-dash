import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  useRouterState,
  type RouterHistory,
} from '@tanstack/react-router';
import { AppLayout } from './layout/AppLayout.js';
import { VIEW_LABELS, VIEW_PATHS } from './layout/views.js';
import { UPLOAD_PATH, UploadScreen } from './photos/index.js';
import { HomeScreen } from './screens/HomeScreen.js';
import { PlaceholderScreen } from './screens/PlaceholderScreen.js';

// The photo upload is a page for the phone: same login, but without the header and the tabs.
function RootLayout() {
  const standalone = useRouterState({ select: (s) => s.location.pathname === UPLOAD_PATH });
  return standalone ? <Outlet /> : <AppLayout />;
}

const rootRoute = createRootRoute({ component: RootLayout });

const routeTree = rootRoute.addChildren([
  createRoute({ getParentRoute: () => rootRoute, path: VIEW_PATHS.inicio, component: HomeScreen }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: VIEW_PATHS.agenda,
    component: () => <PlaceholderScreen title={VIEW_LABELS.agenda} />,
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: VIEW_PATHS.casa,
    component: () => <PlaceholderScreen title={VIEW_LABELS.casa} />,
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: VIEW_PATHS.pc,
    component: () => <PlaceholderScreen title={VIEW_LABELS.pc} />,
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: VIEW_PATHS.fotos,
    component: () => <PlaceholderScreen title={VIEW_LABELS.fotos} />,
  }),
  createRoute({ getParentRoute: () => rootRoute, path: UPLOAD_PATH, component: UploadScreen }),
]);

// Browser history by default; tests pass a memory history.
export function createAppRouter(history?: RouterHistory) {
  return createRouter({ routeTree, ...(history ? { history } : {}) });
}

export function createTestHistory(path = '/') {
  return createMemoryHistory({ initialEntries: [path] });
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
