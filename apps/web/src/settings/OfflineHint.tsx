import { Icon } from '../components/index.js';

/** Says next to a control what cannot be done without our server. The header announces the drop. */
export function OfflineHint({ children }: { children: string }) {
  return (
    <p className="text-body-state text-text-secondary m-0 flex items-start gap-8">
      <Icon name="wifi-off" size={18} className="mt-1 shrink-0" />
      {children}
    </p>
  );
}
