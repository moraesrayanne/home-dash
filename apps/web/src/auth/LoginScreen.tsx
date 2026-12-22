import { useEffect, useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { HttpError, UnreachableError } from '../api/index.js';
import { Eyebrow, GlassCard, InlineAlert, PillButton, type IconName } from '../components/index.js';
import { cx, FOCUS_RING } from '../components/cx.js';
import { usePageTitle } from '../page-title.js';
import { EyeIcon } from './EyeIcon.js';
import { useSession } from './session.js';
import { formatWait, useCountdown } from './use-countdown.js';

/** Used only if a 429 arrives without `retry-after`: the shortest lock of the server. */
const DEFAULT_LOCK_SECONDS = 30;

type Problem = {
  title: string;
  description: string;
  tone: 'danger' | 'warn';
  icon: IconName;
  /** The typed value is what is wrong, so the field itself is marked as invalid. */
  invalidField?: boolean;
  /** Goes away when the lock ends. */
  locked?: boolean;
};

const EXPIRED: Problem = {
  tone: 'warn',
  icon: 'info',
  title: 'Sua sessão terminou',
  description: 'Entre de novo para continuar.',
};

const EMPTY: Problem = {
  tone: 'danger',
  icon: 'alert',
  title: 'Falta a senha',
  description: 'Digite a senha para entrar.',
  invalidField: true,
};

function problemOf(error: unknown): Problem {
  if (error instanceof UnreachableError) {
    return {
      tone: 'danger',
      icon: 'wifi-off',
      title: 'Sem conexão com o servidor',
      description: 'Confira a internet e tente de novo.',
    };
  }
  if (error instanceof HttpError && error.status === 401) {
    return {
      tone: 'danger',
      icon: 'alert',
      title: 'Senha incorreta',
      description: 'Confira a senha e tente de novo.',
      invalidField: true,
    };
  }
  if (error instanceof HttpError && error.status === 429) {
    const wait = formatWait(error.retryAfterSeconds ?? DEFAULT_LOCK_SECONDS);
    return {
      tone: 'danger',
      icon: 'alert',
      title: 'Muitas tentativas seguidas',
      description: `Por segurança, espere ${wait} para tentar de novo.`,
      locked: true,
    };
  }
  return {
    tone: 'danger',
    icon: 'alert',
    title: 'Não foi possível entrar',
    description: 'Tente de novo em instantes.',
  };
}

/**
 * Login of the panel (E3-04): a centered card with the password and one button. The design has
 * no login screen; this one only uses the existing components and tokens.
 */
export function LoginScreen() {
  usePageTitle('Entrar no painel');
  const { login, expired } = useSession();
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(expired ? EXPIRED : null);
  const [secondsLeft, startCountdown] = useCountdown();
  const field = useRef<HTMLInputElement>(null);
  const id = useId();
  const locked = secondsLeft > 0;
  const shown = problem?.locked && !locked ? null : problem;

  useEffect(() => field.current?.focus(), []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (sending || locked) return;
    field.current?.focus();
    if (password === '') {
      setProblem(EMPTY);
      return;
    }
    setSending(true);
    setProblem(null);
    try {
      await login(password);
    } catch (error) {
      setSending(false);
      setProblem(problemOf(error));
      if (error instanceof HttpError && error.status === 429) {
        startCountdown(error.retryAfterSeconds ?? DEFAULT_LOCK_SECONDS);
      }
    }
  };

  return (
    <main className="flex h-full overflow-y-auto p-32">
      <GlassCard as="section" aria-labelledby={`${id}-title`} className="m-auto w-420 max-w-full">
        <Eyebrow>Central Inteligente</Eyebrow>
        <h1 id={`${id}-title`} className="text-title-card m-0 mt-6">
          Entrar no painel
        </h1>
        <form noValidate onSubmit={(event) => void submit(event)} className="mt-20 flex flex-col">
          <label htmlFor={`${id}-password`} className="text-body-strong">
            Senha
          </label>
          <div className="relative mt-8">
            <input
              ref={field}
              id={`${id}-password`}
              name="password"
              type={visible ? 'text' : 'password'}
              autoComplete="current-password"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="go"
              value={password}
              readOnly={sending}
              aria-invalid={shown?.invalidField || undefined}
              aria-describedby={shown ? `${id}-problem` : undefined}
              onChange={(event) => setPassword(event.target.value)}
              className={cx(
                'text-subtitle-strong text-text-primary bg-ink-a50 rounded-button box-border h-(--touch-target) w-full border pr-120 pl-16',
                shown?.invalidField ? 'border-danger' : 'border-white-a60',
                FOCUS_RING,
              )}
            />
            <button
              type="button"
              aria-label={visible ? 'Ocultar senha' : 'Mostrar senha'}
              // Keeps the focus in the field, so the on-screen keyboard does not close.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => setVisible((now) => !now)}
              className={cx(
                'text-caption-strong text-text-chip rounded-button absolute inset-y-0 right-0 flex cursor-pointer items-center gap-6 border-0 bg-transparent px-14',
                FOCUS_RING,
              )}
            >
              <EyeIcon crossed={visible} />
              {visible ? 'Ocultar' : 'Mostrar'}
            </button>
          </div>

          {/* Always mounted: a live region created together with its text is often not read. */}
          <div aria-live="polite" id={`${id}-problem`}>
            {shown ? (
              <InlineAlert
                className="mt-12"
                tone={shown.tone}
                icon={shown.icon}
                title={shown.title}
                description={shown.description}
              />
            ) : null}
          </div>

          <PillButton
            type="submit"
            variant="primary"
            loading={sending}
            disabled={locked}
            // Dimmed less than other disabled controls: the countdown must be readable.
            className="mt-20 min-h-(--touch-target) w-full justify-center tabular-nums disabled:opacity-75!"
          >
            {sending ? 'Entrando' : locked ? `Entrar em ${formatWait(secondsLeft)}` : 'Entrar'}
          </PillButton>
        </form>
      </GlassCard>
    </main>
  );
}
