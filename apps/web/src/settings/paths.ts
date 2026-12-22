// The settings screen (E5-03). Each section has its own address; the order is the one of the menu.
// Notificações, Casa and PC are in the design (AzulConfig) and enter with their own epics.
export const SETTINGS_PATH = '/configuracoes';

export const SETTINGS_SECTIONS = ['aparencia', 'conexoes', 'sobre'] as const;
export type SettingsSectionId = (typeof SETTINGS_SECTIONS)[number];

export const SETTINGS_PATHS = {
  aparencia: '/configuracoes/aparencia',
  conexoes: '/configuracoes/conexoes',
  sobre: '/configuracoes/sobre',
} as const satisfies Record<SettingsSectionId, string>;

export const SETTINGS_LABELS = {
  aparencia: 'Aparência',
  conexoes: 'Conexões',
  sobre: 'Sobre',
} as const satisfies Record<SettingsSectionId, string>;

export const isSettingsPath = (pathname: string): boolean =>
  pathname === SETTINGS_PATH || pathname.startsWith(`${SETTINGS_PATH}/`);

/** "Conexões · Configurações", or only "Configurações" while no section is open. */
export function settingsTitle(pathname: string): string {
  const section = SETTINGS_SECTIONS.find((id) => SETTINGS_PATHS[id] === pathname);
  return section ? `${SETTINGS_LABELS[section]} · Configurações` : 'Configurações';
}
