import { useCallback, useId, useLayoutEffect, useRef, useState, type MouseEvent } from 'react';
import { ConnectionsLink } from '../../../accounts/index.js';
import { GlassCard, Icon, IconButton, PillButton, Skeleton } from '../../../components/index.js';
import { cx } from '../../../components/cx.js';
import type { TaskActions } from '../../../tasks/index.js';
import { useNow } from '../../use-now.js';
import { SkeletonRows } from '../SkeletonRows.js';
import type { CardProps } from '../types.js';
import { NewTaskDialog } from './NewTaskDialog.js';
import { TarefasMessage } from './TarefasMessage.js';
import { TaskRow } from './TaskRow.js';
import { listTime, type AccountProblem, type TarefasData } from './tarefas-state.js';

type TarefasCardProps = CardProps<TarefasData> & { actions?: TaskActions | undefined };

const NO_DATA: TarefasData = { tasks: [] };
/**
 * The header is 34 px from the top of the card, so a 56 px target centered on it would go over the
 * first row. It is moved up by those 6 px and fills exactly the space above the list.
 */
const HEADER_TARGET = 'before:-mt-6';

const ACCOUNT: Record<AccountProblem, { title: string; description: string; link: string }> = {
  not_configured: {
    title: 'Google não configurado',
    description: 'Faltam as credenciais do Google no servidor.',
    link: 'Ver conexões',
  },
  disconnected: {
    title: 'Conecte a sua conta Google',
    description: 'As tarefas vêm do Google Tarefas.',
    link: 'Conectar conta',
  },
  needs_reauth: {
    title: 'Google desconectado',
    description: 'Conecte a conta de novo para ver as tarefas.',
    link: 'Reconectar conta',
  },
};

/**
 * Keeps the keyboard focus when the control that had it moves or goes away: back to the same task,
 * or to the first button of the card. Without this the focus falls to the top of the page.
 */
function useKeptFocus() {
  const card = useRef<HTMLDivElement>(null);
  const kept = useRef<{ task: string | undefined; keyboard: boolean } | null>(null);
  const remember = (event: MouseEvent) => {
    const button = (event.target as Element).closest('button');
    // A click without a pointer has no `detail`: it came from the keyboard.
    if (button)
      kept.current = {
        task: button.dataset['task'] ?? button.dataset['undo'],
        keyboard: event.detail === 0,
      };
  };
  useLayoutEffect(() => {
    if (!kept.current || document.activeElement !== document.body) return;
    const { task, keyboard } = kept.current;
    const buttons = [...(card.current?.querySelectorAll('button') ?? [])];
    const row = buttons.find((b) => task !== undefined && b.dataset['task'] === task);
    // With a finger the list must not scroll by itself.
    (row ?? buttons[0])?.focus({ preventScroll: !keyboard });
  });
  return { card, remember };
}

/** Para hoje (DS_11). It draws its own frame: the paddings and the states differ from `CardShell`. */
export function TarefasCard({
  status: given,
  data = NO_DATA,
  mode,
  onRetry,
  actions,
  className,
}: TarefasCardProps) {
  const { tasks, settling, undo, adding = 'idle', added = 0, said, connect } = data;
  // Without tasks there is nothing to be done with, whatever was said.
  const status = given === 'ready' && tasks.length === 0 ? 'empty' : given;
  const headingId = useId();
  const [writing, setWriting] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const { card, remember } = useKeptFocus();

  const doneCount = tasks.filter((task) => task.done).length;
  // The row that was just tapped stays in its place for a moment before the list goes away.
  const allDone = status === 'ready' && doneCount === tasks.length && !settling;
  if (showDone && !allDone) setShowDone(false);
  const list = status === 'ready' && (!allDone || showDone);

  const write = () => {
    if (actions?.canWrite() ?? true) setWriting(true);
  };
  const close = useCallback(() => {
    setWriting(false);
    actions?.forgetAdd();
  }, [actions]);
  const seeDone = () => {
    actions?.dismissUndo();
    setShowDone(true);
  };

  return (
    <GlassCard
      as="section"
      aria-labelledby={headingId}
      busy={status === 'loading'}
      busyLabel={null}
      padding="none"
      data-status={status}
      data-mode={mode}
      className={cx('min-h-0 flex-1 gap-4 px-22 pt-20 pb-14', className)}
    >
      {/* Not a control: it only watches the clicks of the buttons inside, to keep their focus. */}
      <div ref={card} onClickCapture={remember} className="contents">
        <header className="mb-4 flex h-28 shrink-0 items-center gap-8">
          <h2 id={headingId} className="text-title-card m-0 min-w-0 flex-1 truncate">
            Para hoje
          </h2>
          {undo ? (
            <PillButton data-undo={undo.id} className={HEADER_TARGET} onClick={actions?.undo}>
              Desfazer
            </PillButton>
          ) : showDone ? (
            <PillButton className={HEADER_TARGET} onClick={() => setShowDone(false)}>
              Voltar
            </PillButton>
          ) : null}
          {status === 'loading' ? (
            <span
              role="status"
              className="text-caption-state text-text-secondary sr-only shrink-0 motion-reduce:not-sr-only"
            >
              Carregando
            </span>
          ) : status === 'error' || connect ? (
            <span className="text-caption-strong shrink-0">— / —</span>
          ) : (
            <span className="text-caption-strong shrink-0 tabular-nums">
              {doneCount} / {tasks.length}
              <span className="sr-only"> concluídas</span>
            </span>
          )}
          {list ? (
            <IconButton
              label="Nova tarefa"
              variant="tile"
              size="small"
              className={HEADER_TARGET}
              onClick={write}
            >
              <Icon name="plus" />
            </IconButton>
          ) : null}
        </header>

        {connect ? null : <OutdatedLine data={data} />}

        {status === 'loading' ? <LoadingRows /> : null}
        {status === 'error' ? (
          <TarefasMessage
            announce
            art={
              <Icon name="wifi-off" size={34} strokeWidth="1.8" className="text-text-secondary" />
            }
            title="Não foi possível carregar"
            description="Suas tarefas continuam salvas."
          >
            {onRetry ? (
              <PillButton icon="refresh" onClick={onRetry}>
                Tentar de novo
              </PillButton>
            ) : null}
          </TarefasMessage>
        ) : null}
        {connect ? (
          <TarefasMessage {...ACCOUNT[connect]}>
            <ConnectionsLink primary={connect !== 'not_configured'}>
              {ACCOUNT[connect].link}
            </ConnectionsLink>
          </TarefasMessage>
        ) : status === 'empty' ? (
          <TarefasMessage
            art={
              <div className="rounded-circle border-white-a30 text-text-accent flex aspect-square h-56 min-h-0 items-center justify-center border-2 border-dashed">
                <Icon name="plus" size={24} className="max-h-1/2" />
              </div>
            }
            title="Nenhuma tarefa para hoje"
            description="Adicione algo ou aproveite o dia livre."
          >
            <PillButton variant="primary" icon="plus" onClick={write}>
              Nova tarefa
            </PillButton>
          </TarefasMessage>
        ) : null}
        {allDone && !list ? (
          <TarefasMessage
            art={
              <div className="rounded-circle bg-success-fill-16 border-success-border-35 text-success-icon flex aspect-square h-60 min-h-0 items-center justify-center border">
                <Icon name="check" size={30} strokeWidth="2.6" className="max-h-1/2" />
              </div>
            }
            title="Tudo feito por hoje"
            description={
              tasks.length === 1
                ? '1 de 1 tarefa concluída'
                : `${doneCount} de ${tasks.length} tarefas concluídas`
            }
          >
            <PillButton variant="primary" icon="plus" onClick={write}>
              Nova tarefa
            </PillButton>
            <PillButton onClick={seeDone}>Ver concluídas</PillButton>
          </TarefasMessage>
        ) : null}
        {list ? (
          <ul
            aria-label="Tarefas"
            className="scroll-fade -mx-8 my-0 min-h-0 flex-1 list-none overflow-y-auto p-0 pb-26 [scrollbar-color:var(--color-white-a25)_transparent] [scrollbar-width:thin]"
          >
            {tasks.map((task) => (
              <TaskRow
                key={task.id}
                task={task}
                onToggle={(id, done) => actions?.toggle(id, done)}
              />
            ))}
          </ul>
        ) : null}

        <p role="status" className="sr-only">
          {said}
        </p>
      </div>
      {writing ? (
        <NewTaskDialog
          adding={adding}
          added={added}
          onAdd={(title) => actions?.add(title)}
          onClose={close}
        />
      ) : null}
    </GlassCard>
  );
}

/** The list may be old: since when, and the way to the accounts when that is what it takes. */
function OutdatedLine({ data: { outdatedSince, reconnect } }: { data: TarefasData }) {
  const now = useNow();
  if (outdatedSince === undefined && !reconnect) return null;
  const text = (
    <p className="text-meta-sm text-warn m-0 flex items-center gap-4 tabular-nums">
      <Icon name="alert" size={14} className="shrink-0" />
      {listTime(outdatedSince ?? null, now)}
    </p>
  );
  if (!reconnect) return text;
  return (
    <div className="my-10 flex h-36 shrink-0 items-center justify-between gap-12">
      {text}
      <ConnectionsLink>Reconectar conta</ConnectionsLink>
    </div>
  );
}

function LoadingRows() {
  return (
    <SkeletonRows className="mt-4 gap-20">
      {[0, 1, 2].map((row) => (
        <div key={row} className="flex w-full shrink-0 items-center gap-14">
          <Skeleton width={24} height={24} />
          <div className="flex flex-1 flex-col gap-7">
            <Skeleton width="65%" height={15} />
            <Skeleton width="35%" height={11} />
          </div>
        </div>
      ))}
    </SkeletonRows>
  );
}
