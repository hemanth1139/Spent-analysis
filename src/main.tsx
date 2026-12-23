import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { CloudAppShell } from './components/CloudAppShell.tsx';
import { AmbientCanvas } from './components/ui/AmbientCanvas.tsx';
import { ThemeProvider } from './theme/ThemeProvider.tsx';
import { registerServiceWorker } from './utils/pwa';

registerServiceWorker();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <AmbientCanvas />
      <CloudAppShell />
    </ThemeProvider>
  </StrictMode>
);
