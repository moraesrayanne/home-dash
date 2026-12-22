import { CONNECTIONS_PATH } from '@hd/shared';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  redirect,
  useRouterState,
  type RouterHistory,
} from '@tanstack/react-router';
import { ConnectionsSection, parseConnectionsSearch } from './accounts/index.js';
import { AppLayout } from './layout/AppLayout.js';
import { VIEW_LABELS, VIEW_PATHS } from './layout/views.js';
import { UPLOAD_PATH, UploadScreen } from './photos/index.js';
import { HomeScreen } from './screens/HomeScreen.js';
import { PlaceholderScreen } from './screens/PlaceholderScreen.js';
import {
  AboutSection,
  AppearanceSection,
  SETTINGS_PATH,
  SETTINGS_PATHS,
  SettingsScreen,
} from './settings/index.js';

// The photo upload is a page for the phone: same login, but without the header and the tabs.
function RootLayout() {
  const standalone = useRouterState({ select: (s) => s.location.pathname === UPLOAD_PATH });
  return standalone ? <Outlet /> : <AppLayout />;
}

const rootRoute = createRootRoute({ component: RootLayout });

const settingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: SETTINGS_PATH,
  component: SettingsScreen,
});
const settingsTree = settingsRoute.addChildren([
  createRoute({
    getParentRoute: () => settingsRoute,
    path: '/',
    beforeLoad: () => {
      throw redirect({ to: SETTINGS_PATHS.aparencia, replace: true });
    },
  }),
  createRoute({
    getParentRoute: () => settingsRoute,
    path: 'aparencia',
    component: AppearanceSection,
  }),
  createRoute({
    getParentRoute: () => settingsRoute,
    path: 'conexoes',
    component: ConnectionsSection,
    validateSearch: parseConnectionsSearch,
  }),
  createRoute({ getParentRoute: () => settingsRoute, path: 'sobre', component: AboutSection }),
]);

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
  settingsTree,
  // The server ends a Google connection here, and it is an address people saved: it leads to the
  // section, with the result of the connection.
  createRoute({
    getParentRoute: () => rootRoute,
    path: CONNECTIONS_PATH,
    validateSearch: parseConnectionsSearch,
    beforeLoad: ({ search }) => {
      throw redirect({ to: SETTINGS_PATHS.conexoes, search, replace: true });
    },
  }),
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
