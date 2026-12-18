import { flushSync } from 'react-dom';

export type TurnDirection = 'forward' | 'back';

/**
 * Apply a screen change as a page turn: the View Transitions API captures the old page,
 * `update` renders the new one synchronously, and CSS slides one sheet out and the next in
 * (transform and opacity only). Browsers without the API, and visitors who prefer reduced
 * motion, get the change at once.
 */
export function turnPage(update: () => void, direction: TurnDirection = 'forward') {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!document.startViewTransition || reduce) {
    update();
    return;
  }
  const root = document.documentElement;
  root.dataset.turn = direction;
  const transition = document.startViewTransition(() => flushSync(update));
  // A quick second navigation skips this turn (the update still applies); that is not an error.
  transition.ready.catch(() => {});
  transition.finished
    .catch(() => {})
    .finally(() => {
      if (root.dataset.turn === direction) delete root.dataset.turn;
    });
}
