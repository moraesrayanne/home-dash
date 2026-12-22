import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { ToastProvider } from './notices/index.ts';
import { useViewReporter, WsProvider } from './ws/index.ts';
import './styles.css';

// Inside the provider so the router's view changes reach the WebSocket client.
function ConnectedApp() {
  return <App onViewChange={useViewReporter()} />;
}

const root = document.getElementById('root');
if (root === null) throw new Error('Missing #root element');

createRoot(root).render(
  <StrictMode>
    <WsProvider>
      <ToastProvider>
        <ConnectedApp />
      </ToastProvider>
    </WsProvider>
  </StrictMode>,
);
