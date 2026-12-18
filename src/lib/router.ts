import { useSyncExternalStore } from 'react';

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

const subscribe = (cb: () => void) => {
  window.addEventListener('hashchange', cb);
  return () => window.removeEventListener('hashchange', cb);
};

export function useRoute() {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash);
  return parseRoute(hash);
}

export function navigate(path: string) {
  window.location.hash = path.startsWith('#') ? path : `#/${path.replace(/^\//, '')}`;
}
