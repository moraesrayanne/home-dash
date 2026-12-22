import { ConnectionNotice } from '../connection/index.js';
import { ClockBlock, GreetingBlock } from '../home/HomeHeader.js';

// Header of every screen (104 px, content aligned to the bottom, as in DS_05).
// Greeting, date and clock come from E5-01. The connection slot tells the state of
// our server on every tab (E2-06); the house and PC indicators (RF-03) will sit next to it.
export function Header() {
  return (
    <header className="flex h-104 shrink-0 items-end justify-between">
      <div data-slot="greeting" className="min-w-0">
        <GreetingBlock />
      </div>
      <div className="flex min-w-0 items-center gap-16">
        <div data-slot="connection" className="flex min-w-0 items-center gap-18">
          <ConnectionNotice />
        </div>
        <div data-slot="clock">
          <ClockBlock />
        </div>
      </div>
    </header>
  );
}
