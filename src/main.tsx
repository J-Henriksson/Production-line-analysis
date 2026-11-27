import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/archivo/wdth.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import '@fontsource/ibm-plex-mono/600.css';
import './styles.css';
import App from './App';
import { camera } from './map/camera';
import { useSim } from './sim/store';
import { useUI } from './sim/ui';

document.documentElement.dataset.theme = useUI.getState().theme;

if (import.meta.env.DEV) Object.assign(window, { __camera: camera, __sim: useSim, __ui: useUI });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
