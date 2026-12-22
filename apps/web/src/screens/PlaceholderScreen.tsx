import type { ReactNode } from 'react';

// Provisional content of a tab until its own task replaces it.
export function PlaceholderScreen({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <section className="bg-glass flex h-full flex-col justify-center gap-8 rounded-card border border-white-a12 p-22">
      <p className="text-eyebrow text-text-secondary uppercase">Em construção</p>
      <h1 className="text-heading-greeting text-text-primary">{title}</h1>
      {children}
    </section>
  );
}
