import type { AppearanceSettings, Theme } from '@hd/shared';
import { useId, useState } from 'react';
import { apiRequest, UnreachableError } from '../api/index.js';
import { Chip, Icon, InlineAlert, Toggle } from '../components/index.js';
import { cx } from '../components/cx.js';
import { useConnectionNotice } from '../connection/index.js';
import { useNow } from '../home/use-now.js';
import { activeTheme, isNight } from '../theme/active-theme.js';
import { useAppearance } from '../theme/ThemeSync.js';
import { themeVars } from '../theme/tokens.js';
import { OfflineHint } from './OfflineHint.js';
import { SettingsSection } from './SettingsSection.js';

const THEMES: { id: Theme; name: string; description: string }[] = [
  { id: 'azul', name: 'Azul', description: 'Padrão · o do protótipo original' },
  { id: 'floresta', name: 'Floresta', description: 'Verde-água com menta' },
  { id: 'noite', name: 'Noite', description: 'Índigo com dourado' },
];
const nameOf = (theme: Theme) => THEMES.find(({ id }) => id === theme)!.name;

const Line = ({ width }: { width: string }) => (
  <span className="rounded-bar bg-white-a30 block h-4" style={{ width }} />
);
const BOX =
  'rounded-checkbox bg-white-a08 border-white-a14 flex min-h-0 flex-1 flex-col gap-6 border p-6';

/** Miniature of the Início, in the colors of its theme. Only an illustration. */
function ThemePreview({ theme }: { theme: Theme }) {
  return (
    <div
      aria-hidden="true"
      style={themeVars(theme)}
      className="theme-scope bg-screen text-text-primary rounded-toggle-lg box-border flex h-186 flex-col gap-8 overflow-hidden p-12"
    >
      <div className="flex items-baseline justify-between">
        <span className="text-meta-sm font-semibold">Bom dia.</span>
        <span className="text-value-hour">09:15</span>
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-3 gap-7">
        <div className={BOX}>
          <span className="bg-hero rounded-checkbox block h-28" />
          <Line width="80%" />
          <Line width="55%" />
          <Line width="70%" />
        </div>
        <div className="flex min-h-0 flex-col gap-7">
          <div className={BOX}>
            <span className="text-body-lg-medium">24°</span>
            <Line width="60%" />
          </div>
          <div className={BOX}>
            <Line width="70%" />
            <span className="rounded-bar bg-white-a20 block h-4">
              <span className="rounded-bar bg-accent block h-4 w-[45%]" />
            </span>
          </div>
        </div>
        <div className="flex min-h-0 flex-col gap-7">
          <div className={BOX}>
            <Line width="65%" />
            <span className="rounded-pill bg-accent block h-10 w-20" />
          </div>
          <div className={BOX}>
            <Line width="75%" />
            <span className="flex gap-4">
              <span className="rounded-circle bg-accent size-8" />
              <span className="rounded-circle bg-white-a30 size-8" />
              <span className="rounded-circle bg-white-a30 size-8" />
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

type OptionProps = {
  theme: (typeof THEMES)[number];
  group: string;
  checked: boolean;
  disabled: boolean;
  onChoose: (theme: Theme) => void;
};

/** A native radio button: the arrows of the keyboard and the screen reader come with it. */
function ThemeOption({ theme, group, checked, disabled, onChoose }: OptionProps) {
  const descriptionId = useId();
  return (
    <label
      className={cx(
        'rounded-hero has-focus-visible:outline-text-accent relative flex min-w-0 flex-col gap-12 border-2 px-9 pt-9 pb-13 transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2',
        checked ? 'border-accent bg-accent/10' : 'border-white-a12 bg-white-a05',
        disabled ? 'cursor-not-allowed' : 'cursor-pointer',
      )}
    >
      <input
        type="radio"
        name={group}
        value={theme.id}
        checked={checked}
        disabled={disabled}
        onChange={() => onChoose(theme.id)}
        aria-label={theme.name}
        aria-describedby={descriptionId}
        className="sr-only"
      />
      <ThemePreview theme={theme.id} />
      <span className="flex items-center justify-between px-6">
        <span>
          <span className="text-subtitle-strong block">{theme.name}</span>
          <span id={descriptionId} className="text-caption text-text-secondary mt-2 block">
            {theme.description}
          </span>
        </span>
        <span
          aria-hidden="true"
          className={cx(
            'rounded-circle box-border flex size-26 shrink-0 items-center justify-center',
            checked ? 'bg-accent text-text-on-accent-solid' : 'border-white-a60 border-2',
          )}
        >
          {checked ? <Icon name="check" size={18} /> : null}
        </span>
      </span>
    </label>
  );
}

type Pending = { over: AppearanceSettings; patch: Partial<AppearanceSettings> };

/** Theme of the panel, on every screen and device (E5-04). The server keeps it and tells everyone. */
export function AppearanceSection() {
  const saved = useAppearance();
  const now = useNow();
  const offline = useConnectionNotice().notice !== 'none';
  const group = useId();
  const nightId = useId();
  const [pending, setPending] = useState<Pending | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  // What was just chosen shows at once, until the server says what is saved.
  const patch = pending && pending.over === saved ? pending.patch : {};
  const shown = saved && { ...saved, ...patch };
  const disabled = offline || !shown;

  const save = async (change: Partial<AppearanceSettings>) => {
    if (!saved) return;
    setPending({ over: saved, patch: { ...patch, ...change } });
    setProblem(null);
    try {
      await apiRequest('/api/settings', null, { method: 'PUT', body: { appearance: change } });
    } catch (error) {
      setPending(null);
      setProblem(
        error instanceof UnreachableError
          ? 'O servidor não respondeu. Tente de novo em instantes.'
          : 'Algo deu errado no servidor. Tente de novo em instantes.',
      );
    }
  };

  const nightNow = shown?.autoNight === true && isNight(now) && shown.theme !== 'noite';

  return (
    <SettingsSection
      title="Tema"
      description="Escolha as cores do painel. A mudança vale para todas as telas."
      aside={shown ? <Chip>Tema atual · {nameOf(activeTheme(shown, now))}</Chip> : undefined}
    >
      <div role="radiogroup" aria-label="Tema" className="grid shrink-0 grid-cols-3 gap-16">
        {THEMES.map((theme) => (
          <ThemeOption
            key={theme.id}
            theme={theme}
            group={group}
            checked={shown?.theme === theme.id}
            disabled={disabled}
            onChoose={(chosen) => void save({ theme: chosen })}
          />
        ))}
      </div>
      {/* Always mounted: a live region created together with its text is often not read. */}
      <div role="status" className="shrink-0 empty:hidden">
        {problem ? (
          <InlineAlert tone="warn" title="Não foi possível salvar" description={problem} />
        ) : null}
      </div>
      {offline ? (
        <OfflineHint>Sem conexão com o servidor, não dá para trocar o tema agora.</OfflineHint>
      ) : null}
      <div className="bg-white-a05 border-white-a10 rounded-nav-item flex shrink-0 items-center gap-16 border px-18 py-16">
        <span className="bg-ink-a50 rounded-tile text-text-accent flex size-44 shrink-0 items-center justify-center">
          <Icon name="moon" size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-subtitle-strong m-0">Modo noite automático</h3>
          <p id={nightId} className="text-caption text-text-secondary m-0 mt-2">
            {nightNow
              ? `Ligado: agora vale o Noite, e o ${nameOf(shown.theme)} volta às 06:30.`
              : 'Troca para o tema Noite das 22:00 às 06:30 e volta ao tema escolhido de manhã.'}
          </p>
        </div>
        <Toggle
          label="Modo noite automático"
          aria-describedby={nightId}
          checked={shown?.autoNight === true}
          disabled={disabled}
          onCheckedChange={(autoNight) => void save({ autoNight })}
        />
      </div>
    </SettingsSection>
  );
}
