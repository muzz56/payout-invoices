import { useSyncExternalStore } from 'react';

export type ThemePref = 'system' | 'light' | 'dark';
const KEY = 'payout-theme';
const listeners = new Set<() => void>();
const media = () => window.matchMedia('(prefers-color-scheme: dark)');

export function getPref(): ThemePref {
  // No saved choice means dark: Payout opens dark by default.
  const v = localStorage.getItem(KEY);
  return v === 'light' || v === 'system' ? v : 'dark';
}

function resolved(pref = getPref()): 'light' | 'dark' {
  return pref === 'system' ? (media().matches ? 'dark' : 'light') : pref;
}

export function applyTheme() {
  const t = resolved();
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'dark' ? '#15100b' : '#f6f1e7');
}

export function setPref(pref: ThemePref) {
  localStorage.setItem(KEY, pref);
  applyTheme();
  listeners.forEach((l) => l());
}

export function initTheme() {
  applyTheme();
  media().addEventListener('change', () => {
    applyTheme();
    listeners.forEach((l) => l());
  });
}

export function useThemePref() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    getPref,
    () => 'dark' as ThemePref,
  );
}
