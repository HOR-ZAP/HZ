import { createRoot } from 'react-dom/client';
import 'leaflet/dist/leaflet.css';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';
import {
  LanguageProvider,
  applyDocumentLanguageMeta,
  getStoredLanguage,
} from './i18n/LanguageContext';

// Register PWA Service Worker for full offline shell & map tile caching
registerSW({
  immediate: true,
  onRegisterError(error) {
    console.warn('Service Worker registration warning:', error);
  },
});

// Ensure browser tab title and favicon immediately match user's saved language
applyDocumentLanguageMeta(getStoredLanguage());

createRoot(document.getElementById('root')!).render(
  <LanguageProvider>
    <App />
  </LanguageProvider>
);
