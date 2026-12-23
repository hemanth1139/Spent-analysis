import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { CloudAppShell } from './components/CloudAppShell.tsx';
import { registerServiceWorker } from './utils/pwa';

registerServiceWorker();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CloudAppShell />
  </StrictMode>
);
