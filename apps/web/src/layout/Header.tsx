import { GoogleNotice } from '../accounts/index.js';
import { ConnectionNotice } from '../connection/index.js';
import { ClockBlock, GreetingBlock } from '../home/HomeHeader.js';

// Header of every screen. 64 px, as tall as the clock: the 104 px of DS_05 also hold the house name
// and the city, which are not on the panel; without them the space was left empty at the top.
// Greeting, date and clock come from E5-01. The connection slot tells the state of
// our server on every tab (E2-06); the house and PC indicators (RF-03) will sit next to it.
export function Header() {
  return (
    <header className="flex min-h-64 shrink-0 items-end justify-between">
      <div data-slot="greeting" className="min-w-0">
        <GreetingBlock />
      </div>
      <div className="flex min-w-0 items-center gap-16">
        <div data-slot="connection" className="flex min-w-0 items-center gap-18">
          <ConnectionNotice />
        </div>
        <div data-slot="google" className="flex min-w-0 items-center">
          <GoogleNotice />
        </div>
        <div data-slot="clock">
          <ClockBlock />
        </div>
      </div>
    </header>
  );
}
