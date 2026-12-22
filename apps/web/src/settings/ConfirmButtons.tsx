import { useState } from 'react';
import { PillButton } from '../components/index.js';

type Props = {
  label: string;
  question: string;
  confirmLabel: string;
  sending: boolean;
  sendingLabel: string;
  /** The action cannot be done now. "Cancelar" still works. */
  disabled?: boolean;
  onConfirm: () => void;
};

/**
 * Asks before acting. "Cancelar" takes the place of the first button (it is the same one), so a
 * double tap cancels instead of confirming, and the keyboard focus is not lost.
 */
export function ConfirmButtons({
  label,
  question,
  confirmLabel,
  sending,
  sendingLabel,
  disabled = false,
  onConfirm,
}: Props) {
  const [asking, setAsking] = useState(false);
  return (
    <div className="flex flex-col gap-20">
      <p role="status" className="text-body-strong m-0 empty:hidden">
        {asking ? question : null}
      </p>
      <div className="flex flex-wrap gap-20">
        <PillButton disabled={sending || (disabled && !asking)} onClick={() => setAsking(!asking)}>
          {asking ? 'Cancelar' : label}
        </PillButton>
        {asking ? (
          <PillButton
            loading={sending}
            loadingLabel={sendingLabel}
            disabled={disabled}
            onClick={onConfirm}
          >
            {confirmLabel}
          </PillButton>
        ) : null}
      </div>
    </div>
  );
}
