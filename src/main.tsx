import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { WorkspaceProvider } from './context/WorkspaceContext.tsx';
import './index.css';

// Google Maps Platform Case A (GHP Demo Key) runtime quota & auth failure trap
(function setupGoogleMapsQuotaListener() {
  const win = window as unknown as {
    gm_authFailure?: () => void;
    __gmpQuotaExceeded?: boolean;
  };

  const triggerQuotaExceeded = () => {
    win.__gmpQuotaExceeded = true;
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  };

  const prevAuthFailure = win.gm_authFailure;
  win.gm_authFailure = () => {
    triggerQuotaExceeded();
    if (typeof prevAuthFailure === 'function') {
      prevAuthFailure();
    }
  };

  const origConsoleError = console.error;
  console.error = (...args: unknown[]) => {
    const joined = args.map((a) => String(a)).join(' ');
    if (
      joined.includes('OverQuotaMapError') ||
      joined.includes('QuotaExceeded') ||
      joined.includes('BillingNotEnabledMapError') ||
      joined.includes('ApiProjectMapError')
    ) {
      triggerQuotaExceeded();
    }
    origConsoleError.apply(console, args);
  };
})();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <WorkspaceProvider>
        <App />
      </WorkspaceProvider>
    </ErrorBoundary>
  </StrictMode>,
);
