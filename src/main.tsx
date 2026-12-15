import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { useStore } from './store';
import { initTheme } from './lib/theme';

initTheme();

// `?demo` opens straight into fictional sample data, without touching anyone's real data.
if (new URLSearchParams(window.location.search).has('demo')) {
  const { deals, invoices, loadSample } = useStore.getState();
  if (!deals.length && !invoices.length) loadSample();
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
