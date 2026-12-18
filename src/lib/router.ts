import { useSyncExternalStore } from 'react';
import { turnPage } from './pageTurn';

export type Route =
  | { view: 'dashboard' }
  | { view: 'pipeline' }
  | { view: 'invoices' }
  | { view: 'invoice'; id: string }
  | { view: 'settings' };

export function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  switch (parts[0]) {
    case 'pipeline':
      return { view: 'pipeline' };
    case 'invoices':
      return parts[1] ? { view: 'invoice', id: decodeURIComponent(parts[1]) } : { view: 'invoices' };
    case 'settings':
      return { view: 'settings' };
    default:
      return { view: 'dashboard' };
  }
}

// The rendered route lags the URL by one step so a screen change can run as a page turn:
// the old page is captured first, then the new one renders.
const ORDER: Route['view'][] = ['dashboard', 'pipeline', 'invoices', 'invoice', 'settings'];
let current = window.location.hash;
const listeners = new Set<() => void>();

window.addEventListener('hashchange', () => {
  const next = window.location.hash;
  if (next === current) return;
  const from = parseRoute(current).view;
  const to = parseRoute(next).view;
  const apply = () => {
    current = next;
    listeners.forEach((l) => l());
  };
  turnPage(apply, ORDER.indexOf(to) < ORDER.indexOf(from) ? 'back' : 'forward');
});

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
};

export function useRoute() {
  // The build-time first screen is the overview, so hydration starts from an empty hash.
  const hash = useSyncExternalStore(subscribe, () => current, () => '');
  return parseRoute(hash);
}

export function navigate(path: string) {
  window.location.hash = path.startsWith('#') ? path : `#/${path.replace(/^\//, '')}`;
}
