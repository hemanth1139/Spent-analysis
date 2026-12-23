import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { CloudAppShell } from './components/CloudAppShell.tsx';
import { registerServiceWorker } from './utils/pwa';

registerServiceWorker();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <div className="app-bg" aria-hidden="true" />
    <div className="relative z-10 min-h-screen">
      <CloudAppShell />
    </div>
  </StrictMode>
);
