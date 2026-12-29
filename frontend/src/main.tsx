import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.tsx';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { preloadInitialPortal } from './routes/portalLoader';

const GOOGLE_FONTS_HREF =
  'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap';

const bootstrap = async () => {
  if (typeof window !== 'undefined') {
    await preloadInitialPortal(window.location.pathname);

    // Defer optional webfont stylesheet until after initial paint so LCP never waits on fonts
    const attachFonts = () => {
      if (document.querySelector(`link[rel="stylesheet"][href="${GOOGLE_FONTS_HREF}"]`)) return;
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = GOOGLE_FONTS_HREF;
      document.head.appendChild(link);
    };

    if (document.readyState === 'complete') {
      window.setTimeout(attachFonts, 250);
    } else {
      window.addEventListener('load', () => window.setTimeout(attachFonts, 250), { once: true });
    }
  }

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <ErrorBoundary
        fallbackTitle="Application Error"
        fallbackDescription="ResQ encountered a startup or layout problem. You can reload the application."
      >
        <App />
      </ErrorBoundary>
    </StrictMode>,
  );
};

void bootstrap();
