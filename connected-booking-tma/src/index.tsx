import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { WebCabinet } from './web/WebCabinet';
import { isWebMode } from './web/isWeb';

import '@telegram-apps/telegram-ui/dist/styles.css';
import './index.css';

import { TonConnectUIProvider } from '@tonconnect/ui-react';
import { LanguageProvider } from './helpers/LanguageContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { CrashScreen } from './components/CrashScreen';

console.log('### index.tsx loaded');

const rootElement = document.getElementById('root');

if (!rootElement) {
  console.error('Root element #root not found in index.html');
} else {
  const manifestUrl = new URL('tonconnect-manifest.json', window.location.href).toString();

  ReactDOM.createRoot(rootElement).render(
    <React.StrictMode>
      <TonConnectUIProvider manifestUrl={manifestUrl}>
        <LanguageProvider>
          <ErrorBoundary fallback={CrashScreen}>
            {isWebMode() ? <WebCabinet /> : <App />}
          </ErrorBoundary>
        </LanguageProvider>
      </TonConnectUIProvider>
    </React.StrictMode>,
  );
}