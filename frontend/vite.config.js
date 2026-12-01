import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The stylesheets size type, spacing and readable widths in px (~900 values).
// px never grows, so on wide viewports - large monitors, or any screen at
// reduced browser zoom, where the CSS viewport becomes much wider - cards,
// text blocks and sidebars stayed small inside a wide page. This converts
// px to rem (16px = 1rem) for the properties below at build time, and
// layout.css makes the root font-size fluid above 1920 CSS px. At or below
// 1920px nothing changes (root stays at the browser default, 16px); wider
// viewports scale type, spacing and readable widths together, in proportion.
// Borders, radii, shadows, icon boxes and media-query breakpoints stay px.
const REM_PROPS = new Set([
  'font-size', 'line-height',
  'padding', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
  'padding-inline', 'padding-block', 'padding-inline-start', 'padding-inline-end',
  'margin', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left',
  'margin-inline', 'margin-block',
  'gap', 'row-gap', 'column-gap',
  'max-width', 'min-width', 'grid-template-columns',
]);
function pxToRem() {
  return {
    postcssPlugin: 'px-to-rem-fluid',
    Declaration(decl) {
      if (!REM_PROPS.has(decl.prop) || !decl.value.includes('px') || decl.value.includes('url(')) return;
      const next = decl.value.replace(/(-?\d*\.?\d+)px\b/g, (_, n) => {
        const rem = Number(n) / 16;
        return rem === 0 ? '0' : `${Number(rem.toFixed(4))}rem`;
      });
      if (next !== decl.value) decl.value = next;
    },
  };
}
pxToRem.postcss = true;

export default defineConfig({
  plugins: [react()],
  css: {
    postcss: { plugins: [pxToRem()] },
  },
  build: {
    // Admin screens are lazy-loaded; keep vendor code in its own long-cached chunk.
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom', 'react-router-dom'],
        },
      },
    },
  },
  server: {
    port: 5173,
    // Proxies to `wrangler pages dev` (run separately: `npm run pages:dev`
    // in another terminal), which serves the Pages Functions API on :8788.
    proxy: {
      '/api': 'http://localhost:8788',
    },
  },
});
