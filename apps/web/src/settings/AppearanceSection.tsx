import { Chip, Icon } from '../components/index.js';
import { SettingsSection } from './SettingsSection.js';

const Line = ({ width }: { width: string }) => (
  <span className="rounded-bar bg-white-a30 block h-4" style={{ width }} />
);
const BOX =
  'rounded-checkbox bg-white-a08 border-white-a14 flex min-h-0 flex-1 flex-col gap-6 border p-6';

/** Miniature of the Início, in the colors of the theme in use. Only an illustration. */
function ThemePreview() {
  return (
    <div
      aria-hidden="true"
      className="bg-screen rounded-toggle-lg box-border flex h-186 flex-col gap-8 overflow-hidden p-12"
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

/**
 * Azul is the only theme for now, so nothing here is a control: the choice, the other two and the
 * automatic night mode of the design come with E5-04.
 */
export function AppearanceSection() {
  return (
    <SettingsSection
      title="Tema"
      description="As cores do painel, em todas as telas."
      aside={<Chip>Tema atual · Azul</Chip>}
    >
      <div className="grid grid-cols-3 gap-16">
        <div className="rounded-hero border-accent bg-accent/10 flex min-w-0 flex-col gap-12 border-2 px-9 pt-9 pb-13">
          <ThemePreview />
          <div className="flex items-center justify-between px-6">
            <div>
              <h3 className="text-subtitle-strong m-0">Azul</h3>
              <p className="text-caption text-text-secondary m-0 mt-2">
                Padrão · o do protótipo original
              </p>
            </div>
            <span className="rounded-circle bg-accent text-text-on-accent flex size-26 shrink-0 items-center justify-center">
              <Icon name="check" size={18} />
            </span>
          </div>
        </div>
      </div>
    </SettingsSection>
  );
}
