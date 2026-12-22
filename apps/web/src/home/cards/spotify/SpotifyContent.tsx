import type { HomeMode } from '../types.js';

type Props = { data?: unknown; mode?: HomeMode | undefined };

// Placeholder: the real content of this card comes in its own epic (see the backlog).
// It only replaces this file; the states around it already work.
export function SpotifyContent({ mode }: Props) {
  return (
    <p data-mode={mode} className="text-body text-text-secondary m-0">
      Conteúdo em construção.
    </p>
  );
}
