// Puts the first-visit welcome screen into dist/index.html and inlines the stylesheet, so a new
// visitor sees the finished screen as soon as the HTML arrives instead of after the app's script
// has downloaded and run. The app then hydrates that markup in place.
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = root + 'dist/';
const BASE = '/payout-invoices/';

// Just enough of a browser for the app's modules to load in Node: a first visit, nothing saved.
const noop = () => {};
const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
globalThis.window = Object.assign(globalThis, {
  location: { hash: '', search: '' },
  addEventListener: noop,
  removeEventListener: noop,
  matchMedia: () => ({ matches: false, addEventListener: noop, removeEventListener: noop }),
});

const { render } = await import(root + 'dist-ssr/entry-server.js');
const app = render();

let html = readFileSync(dist + 'index.html', 'utf8');

// Inline the stylesheet: on a slow first load it otherwise queues behind the fonts and script.
const link = html.match(/<link rel="stylesheet"[^>]*href="([^"]+\.css)"[^>]*>/);
if (!link) throw new Error('prerender: stylesheet link not found');
const css = readFileSync(dist + link[1].replace(BASE, ''), 'utf8');
html = html.replace(link[0], () => `<style>${css}</style>`);

// The static screen only fits a first visit to the overview. Anyone with saved deals or
// invoices, a deep link or ?demo gets an empty root and the app renders as before.
// Decided in <head>, before any of the static screen can paint (on a slow connection the HTML
// arrives in pieces); the screen stays hidden until the script after it has cleared it.
const decide = `<style>.no-shell #root{visibility:hidden}</style><script>(function(){var k=0;try{var s=(JSON.parse(localStorage.getItem('payout-data')||'null')||{}).state||{};k=!((s.deals||[]).length||(s.invoices||[]).length)&&/^#?\\/?$/.test(location.hash)&&!/[?&]demo(=|&|$)/.test(location.search)}catch(e){}if(!k)document.documentElement.classList.add('no-shell')})()</script>`;
const clear = `<script>(function(){var d=document.documentElement;if(d.classList.contains('no-shell')){document.getElementById('root').textContent='';d.classList.remove('no-shell')}})()</script>`;
if (!html.includes('</title>')) throw new Error('prerender: <title> not found');
html = html.replace('</title>', () => `</title>\n    ${decide}`);
if (!html.includes('<div id="root"></div>')) throw new Error('prerender: empty #root not found');
html = html.replace('<div id="root"></div>', () => `<div id="root">${app}</div>${clear}`);

writeFileSync(dist + 'index.html', html);
rmSync(root + 'dist-ssr', { recursive: true, force: true });
console.log(`prerender: welcome screen ${(app.length / 1024).toFixed(1)} KB, stylesheet ${(css.length / 1024).toFixed(1)} KB inlined`);
