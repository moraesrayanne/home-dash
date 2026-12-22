import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon.js';

type EmptyStateProps = {
  icon?: IconName;
  title: string;
  description?: string;
  // A button (PillButton) when there is something to do.
  action?: ReactNode;
  // Heading level of the title inside its card; h1 only when it is the whole screen.
  headingAs?: 'h1' | 'h2' | 'h3' | 'h4' | 'p';
};

// Empty state of a card (DS_07): 72 px circle with an icon, title, short explanation. Always
// icon plus text.
export function EmptyState({
  icon = 'inbox',
  title,
  description,
  action,
  headingAs: Heading = 'h3',
}: EmptyStateProps) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-10 text-center">
      <div className="rounded-circle border-white-a12 text-text-accent flex size-72 items-center justify-center border bg-(image:--empty-circle-bg)">
        <Icon name={icon} size={30} />
      </div>
      <Heading className="text-title-state text-text-primary m-0">{title}</Heading>
      {description ? (
        <p className="text-body-state text-text-secondary m-0 max-w-280">{description}</p>
      ) : null}
      {action}
    </div>
  );
}
