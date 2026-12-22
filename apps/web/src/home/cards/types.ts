/**
 * The four states every Início card can be in (DS_07 to DS_11), plus `soon`: a card whose
 * integration is not built yet. It never waits for data, so it must not look like loading.
 */
export type CardStatus = 'loading' | 'empty' | 'error' | 'ready' | 'soon';

/** What `useHomeState` works out for one card. */
export type CardState<TData = unknown> = { status: CardStatus; data?: TData };

/** Whole-screen variation of the Início (see `home-mode.ts`). Cards may adapt their content. */
export type HomeMode = 'day' | 'night' | 'offline' | 'loading';

/**
 * Contract shared by all five cards: `{ status, data }` (E2-03 hub). `data` is typed by each
 * card; until the content epics land it is `unknown`. Only `status` decides what is drawn.
 */
export type CardProps<TData = unknown> = {
  status: CardStatus;
  data?: TData;
  mode?: HomeMode | undefined;
  // Shows a "try again" button in the failure notice. Without it the notice has no button.
  onRetry?: (() => void) | undefined;
  // Layout of the card inside its column (height, flex); set by the grid, not by the card.
  className?: string | undefined;
};

export type CardCopy = {
  title: string;
  description?: string;
};
