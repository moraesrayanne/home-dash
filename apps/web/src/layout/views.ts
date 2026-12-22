// The five screens of the panel. The ids are what the tablet reports to the server in `view.changed`.
export const VIEWS = ['inicio', 'agenda', 'casa', 'pc', 'fotos'] as const;
export type View = (typeof VIEWS)[number];

export const VIEW_PATHS = {
  inicio: '/',
  agenda: '/agenda',
  casa: '/casa',
  pc: '/pc',
  fotos: '/fotos',
} as const satisfies Record<View, string>;

export const VIEW_LABELS = {
  inicio: 'Início',
  agenda: 'Agenda',
  casa: 'Casa',
  pc: 'PC',
  fotos: 'Fotos',
} as const satisfies Record<View, string>;

/** The tab of an address, or `undefined` on a screen that is not a tab (the settings). */
export function tabFromPath(pathname: string): View | undefined {
  return VIEWS.find((view) => VIEW_PATHS[view] === pathname);
}
