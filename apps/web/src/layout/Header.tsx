// Header of every screen (104 px, content aligned to the bottom, as in DS_05).
// Both slots are only reserved here: the clock and greeting come from E5-01 and the
// connection indicators from the WebSocket client (E2-03, RF-03).
export function Header() {
  return (
    <header className="flex h-104 shrink-0 items-end justify-between">
      <div data-slot="clock" className="min-w-0" />
      <div data-slot="connection" className="flex min-w-0 items-center gap-18" />
    </header>
  );
}
