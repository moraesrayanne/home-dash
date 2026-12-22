import type { View as WireView } from '@hd/shared';
import type { View as TabView } from '../layout/views.js';

// The tab bar ids are in Portuguese; the wire contract (`view.changed`) uses English ids.
const WIRE_VIEW = {
  inicio: 'home',
  agenda: 'agenda',
  casa: 'house',
  pc: 'pc',
  fotos: 'photos',
} as const satisfies Record<TabView, WireView>;

export const toWireView = (view: TabView): WireView => WIRE_VIEW[view];
