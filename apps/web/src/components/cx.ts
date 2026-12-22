// Joins class names, skipping empty values. Variants are written so their classes never
// conflict, so no merge step (tailwind-merge) is needed.
export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ');
}

// Keyboard focus ring shared by every interactive component (CONTRIBUTING: visible focus).
// The light accent (text-accent), not `accent`: the ring needs 3:1 against the background glows and
// `accent` only reaches 2.2:1 there (theme/contrast.test.ts).
export const FOCUS_RING =
  'outline-offset-2 focus-visible:outline-2 focus-visible:outline-text-accent';

// The design draws some controls at 36 to 52 px. The clickable area is always at least
// --touch-target (56 px): an invisible pseudo-element grows the hit area without changing the
// drawing (docs/design/theme.md). The element must be positioned, which `relative` does.
export const TOUCH_TARGET =
  "relative before:absolute before:top-1/2 before:left-1/2 before:h-(--touch-target) before:w-[max(100%,var(--touch-target))] before:-translate-1/2 before:content-['']";

// States shared by every control: pressed feedback (DS_12 suggests opacity .85) and disabled
// (the design dims offline controls to .4).
export const CONTROL_STATES =
  'cursor-pointer active:opacity-85 disabled:cursor-not-allowed disabled:opacity-40 disabled:active:opacity-40';
