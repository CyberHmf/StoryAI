import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Aucun Service Worker : désinstaller automatiquement tout ancien SW/cache résiduel
if (typeof window !== 'undefined') {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.getRegistrations().then((regs) => {
      regs.forEach((reg) => void reg.unregister());
    });
  }
  if ('caches' in window) {
    caches.keys().then((keys) => {
      keys.forEach((key) => void caches.delete(key));
    });
  }
}

createRoot(document.getElementById('root')!).render(<App />);
