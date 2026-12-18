import { lazy, type ComponentType } from 'react';
import type { Route } from './router';

// The pipeline (drag and drop), the invoice editor and settings load on demand.
// Once a screen's code has arrived it renders straight away, without a Suspense
// fallback, so moving between screens never flashes an empty page.
function lazyView<P extends object>(load: () => Promise<{ default: ComponentType<P> }>) {
  let loaded: ComponentType<P> | undefined;
  const preload = () =>
    load().then((m) => {
      loaded = m.default;
    });
  const Lazy = lazy(() => preload().then(() => ({ default: loaded! })));
  function View(props: P) {
    const Loaded = loaded;
    return Loaded ? <Loaded {...props} /> : <Lazy {...props} />;
  }
  return { View, preload };
}

const pipeline = lazyView(() => import('../views/Pipeline'));
const editor = lazyView(() => import('../views/InvoiceEditor'));
const settings = lazyView(() => import('../views/Settings'));

export const Pipeline = pipeline.View;
export const InvoiceEditor = editor.View;
export const Settings = settings.View;

const PRELOAD: Partial<Record<Route['view'], () => Promise<void>>> = {
  pipeline: pipeline.preload,
  invoice: editor.preload,
  settings: settings.preload,
};

/** Resolves once the code for this screen is ready (at once for screens in the main bundle). */
export function preloadView(view: Route['view']): Promise<void> {
  return (PRELOAD[view]?.() ?? Promise.resolve()).catch(() => {});
}

/**
 * Fetch every other screen once the page has loaded and painted, while the browser is idle,
 * so the extra code never competes with the first screen.
 */
export function prefetchViews() {
  const run = () => Object.values(PRELOAD).forEach((load) => load().catch(() => {}));
  const later = () =>
    setTimeout(() => {
      if ('requestIdleCallback' in window) requestIdleCallback(run, { timeout: 2000 });
      else run();
    }, 1200);
  if (document.readyState === 'complete') later();
  else window.addEventListener('load', later, { once: true });
}
