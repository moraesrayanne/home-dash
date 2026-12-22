import { useId, type ReactNode } from 'react';
import { GlassCard } from '../components/index.js';

type SectionProps = {
  title: string;
  description?: string;
  /** On the right of the title: the current value of the section. */
  aside?: ReactNode;
  children: ReactNode;
};

/** The card on the right of the menu, with the content of one section. */
export function SettingsSection({ title, description, aside, children }: SectionProps) {
  const id = useId();
  return (
    <GlassCard
      as="section"
      aria-labelledby={id}
      padding="none"
      className="min-h-0 gap-18 overflow-y-auto px-28 py-26 [scrollbar-color:var(--color-white-a25)_transparent] [scrollbar-width:thin]"
    >
      <div className="flex items-start justify-between gap-16">
        <div className="min-w-0">
          <h2 id={id} className="text-title-card m-0">
            {title}
          </h2>
          {description ? (
            <p className="text-body text-text-secondary m-0 mt-4">{description}</p>
          ) : null}
        </div>
        {aside}
      </div>
      {children}
    </GlassCard>
  );
}

type BlockProps = { title: string; aside?: ReactNode; children?: ReactNode };

/** A framed group inside a section, like the "Modo noite automático" row of the design. */
export function SettingsBlock({ title, aside, children }: BlockProps) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className="bg-white-a05 border-white-a10 rounded-nav-item flex shrink-0 flex-col gap-14 border px-18 py-16"
    >
      <div className="flex flex-wrap items-center justify-between gap-12">
        <h3 id={id} className="text-subtitle-strong m-0">
          {title}
        </h3>
        {aside}
      </div>
      {children}
    </section>
  );
}
