import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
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

// Paper grain goes on once the page has loaded, so its image never competes with first paint.
const addGrain = () => requestAnimationFrame(() => document.documentElement.classList.add('paper-grain'));
if (document.readyState === 'complete') addGrain();
else window.addEventListener('load', addGrain, { once: true });

// Render once the landing screen's code is in (index.html already preloads it), so the
// first paint is the finished screen rather than an empty frame that fills in later.
// A first visit arrives with the welcome screen already in the HTML (see scripts/prerender.mjs):
// hydrate it in place so nothing repaints; otherwise render from scratch.
const container = document.getElementById('root')!;
const app = (
  <StrictMode>
    <App />
  </StrictMode>
);
preloadView(parseRoute(window.location.hash).view).then(() => {
  if (container.firstElementChild) hydrateRoot(container, app);
  else createRoot(container).render(app);
});
