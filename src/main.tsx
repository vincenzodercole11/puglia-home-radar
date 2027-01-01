import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';

// Register PWA Service Worker on web origins (skip inside Capacitor native localhost container)
if (
  'serviceWorker' in navigator &&
  window.location.protocol.startsWith('http') &&
  !(window.location.hostname === 'localhost' && !window.location.port)
) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js')
      .then((reg) => reg.update().catch(() => {}))
      .catch(() => {});
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
