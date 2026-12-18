import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Early in <head> (after charset and viewport) and before the stylesheet, so nothing waits on CSS.
const VIEWPORT = /<meta name="viewport"[^>]*>/;
function afterViewport(html: string, tags: string[]) {
  if (!VIEWPORT.test(html)) throw new Error('index.html needs a viewport meta tag');
  return html.replace(VIEWPORT, (m) => [m, ...tags].join('\n    '));
}

// The two Latin font files every screen paints with, preloaded so they start with the page.
// Low priority: the app's script matters more for first paint, and until the fonts arrive the
// metric-matched fallbacks in index.css hold the same layout, so the swap doesn't shift anything.
const CRITICAL_FONTS = [/instrument-sans-latin-wght-normal-.*\.woff2$/, /fraunces-latin-opsz-normal-.*\.woff2$/];

function preloadFonts(): Plugin {
  let base = '/';
  return {
    name: 'payout:preload-fonts',
    apply: 'build',
    configResolved(config) {
      base = config.base;
    },
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        const files = Object.keys(ctx.bundle ?? {}).filter((f) => CRITICAL_FONTS.some((re) => re.test(f)));
        const tags = files.map((f) => `<link rel="preload" href="${base}${f}" as="font" type="font/woff2" crossorigin fetchpriority="low" />`);
        return afterViewport(html, tags);
      },
    },
  };
}

// Screens that load on demand, by route. When the page is opened straight onto one of
// them, a small inline script asks for that screen's code in parallel with the main
// bundle, instead of after it has run.
const ROUTE_CHUNKS: Record<string, string> = {
  pipeline: '/src/views/Pipeline.tsx',
  invoice: '/src/views/InvoiceEditor.tsx',
  settings: '/src/views/Settings.tsx',
};

function preloadRouteChunk(): Plugin {
  let base = '/';
  return {
    name: 'payout:preload-route-chunk',
    apply: 'build',
    configResolved(config) {
      base = config.base;
    },
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        const chunks = Object.values(ctx.bundle ?? {}).filter((c) => c.type === 'chunk');
        const entry = chunks.find((c) => c.isEntry);
        const map: Record<string, string[]> = {};
        for (const [route, src] of Object.entries(ROUTE_CHUNKS)) {
          const chunk = chunks.find((c) => c.facadeModuleId?.endsWith(src));
          if (!chunk) continue;
          map[route] = [chunk.fileName, ...chunk.imports.filter((f) => f !== entry?.fileName)].map((f) => base + f);
        }
        const js = `(function(){var m=${JSON.stringify(map)},p=location.hash.replace(/^#[/]?/,'').split('/'),r=p[0]==='invoices'&&p[1]?'invoice':p[0];(m[r]||[]).forEach(function(f){var l=document.createElement('link');l.rel='modulepreload';l.href=f;document.head.appendChild(l)})})()`;
        return afterViewport(html, [`<script>${js}</script>`]);
      },
    },
  };
}

export default defineConfig({
  base: '/payout-invoices/',
  plugins: [react(), tailwindcss(), preloadFonts(), preloadRouteChunk()],
});
