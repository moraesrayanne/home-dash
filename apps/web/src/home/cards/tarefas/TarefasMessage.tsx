import type { ReactNode } from 'react';

type Props = {
  /** The only part that shrinks, when the screen is lower than the 800 px of the design. */
  art?: ReactNode;
  title: string;
  description: string;
  /** Read aloud when it appears, for a failure. */
  announce?: boolean;
  children?: ReactNode;
};

/** Body of the card when there is no list to show (DS_11: all done, empty and failure). */
export function TarefasMessage({ art, title, description, announce, children }: Props) {
  return (
    <div
      role={announce ? 'status' : undefined}
      className="flex min-h-0 flex-1 flex-col items-center justify-center gap-8 text-center"
    >
      {art}
      <h3 className="text-title-state m-0 shrink-0">{title}</h3>
      <p className="text-caption text-text-secondary m-0 shrink-0">{description}</p>
      {children ? <div className="mt-4 flex shrink-0 gap-8">{children}</div> : null}
    </div>
  );
}
