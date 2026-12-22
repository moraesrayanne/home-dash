import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { InlineAlert, PillButton } from '../../../components/index.js';
import { cx, FOCUS_RING } from '../../../components/cx.js';
import type { Adding } from '../../../tasks/index.js';

/** Limit of `task.add` in the contract. */
const TITLE_MAX = 500;

const PROBLEMS: Partial<Record<Adding, { title: string; description: string }>> = {
  offline: {
    title: 'Sem conexão com o servidor',
    description: 'A tarefa não foi enviada. O texto continua aqui: tente de novo em instantes.',
  },
  failed: {
    title: 'O servidor não confirmou a tarefa',
    description: 'Ela pode ter sido criada. Confira a lista antes de tentar de novo.',
  },
};

type Props = {
  adding: Adding;
  /** Grows when a creation is confirmed: the dialog closes then, and not before. */
  added: number;
  onAdd: (title: string) => void;
  onClose: () => void;
};

/**
 * Title of a new task. The card is at the bottom of the screen, where the on-screen keyboard opens,
 * so the field is in a dialog at the top (look of `Ag_NovoCompromisso`).
 */
export function NewTaskDialog({ adding, added, onAdd, onClose }: Props) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState('');
  const [missing, setMissing] = useState(false);
  const [addedBefore] = useState(added);
  const sending = adding === 'sending';
  const problem = PROBLEMS[adding];

  useLayoutEffect(() => {
    const element = dialog.current;
    element?.showModal();
    field.current?.focus();
    // Closing, and not only removing, gives the focus back to the button that opened it.
    return () => element?.close();
  }, []);

  useEffect(() => {
    if (added > addedBefore) onClose();
  }, [added, addedBefore, onClose]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (sending) return;
    field.current?.focus();
    const text = title.trim();
    setMissing(text === '');
    if (text !== '') onAdd(text);
  };

  return (
    <dialog
      ref={dialog}
      aria-labelledby={`${id}-title`}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="dialog-surface rounded-card border-white-a18 text-text-primary mx-auto mt-20 mb-0 box-border max-h-[calc(100%-40px)] w-600 max-w-[calc(100%-40px)] overflow-y-auto border p-26"
    >
      <form noValidate onSubmit={submit} className="flex flex-col gap-16">
        <h2 id={`${id}-title`} className="text-title-card m-0">
          Nova tarefa
        </h2>
        <div className="flex flex-col gap-8">
          <label htmlFor={`${id}-field`} className="text-body-strong">
            O que precisa ser feito?
          </label>
          <input
            ref={field}
            id={`${id}-field`}
            type="text"
            autoComplete="off"
            enterKeyHint="done"
            maxLength={TITLE_MAX}
            value={title}
            readOnly={sending}
            aria-invalid={missing || undefined}
            aria-describedby={`${id}-problem`}
            onChange={(event) => {
              setTitle(event.target.value);
              setMissing(false);
            }}
            className={cx(
              'text-subtitle-strong text-text-primary bg-ink-a50 rounded-tile box-border h-(--touch-target) w-full border px-16',
              missing ? 'border-danger' : 'border-white-a60',
              FOCUS_RING,
            )}
          />
          {/* Always mounted: a live region created together with its text is often not read. */}
          <div aria-live="polite" id={`${id}-problem`}>
            {missing ? (
              <p className="text-caption-state text-danger-text m-0">Escreva a tarefa.</p>
            ) : problem ? (
              <InlineAlert title={problem.title} description={problem.description} />
            ) : null}
          </div>
        </div>
        <div className="flex justify-end gap-10 pb-10">
          <PillButton onClick={onClose}>Cancelar</PillButton>
          <PillButton type="submit" variant="primary" loading={sending} loadingLabel="salvando">
            Salvar
          </PillButton>
        </div>
      </form>
    </dialog>
  );
}
