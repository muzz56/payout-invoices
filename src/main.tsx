import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { useStore } from './store';
import { initTheme } from './lib/theme';
import { parseRoute } from './lib/router';
import { preloadView } from './lib/views';

initTheme();

// `?demo` opens straight into fictional sample data, without touching anyone's real data.
if (new URLSearchParams(window.location.search).has('demo')) {
  const { deals, invoices, loadSample } = useStore.getState();
  if (!deals.length && !invoices.length) loadSample();
}

// Render once the landing screen's code is in (index.html already preloads it), so the
// first paint is the finished screen rather than an empty frame that fills in later.
preloadView(parseRoute(window.location.hash).view).then(() =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  ),
);
