import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

// GitHub Pages can't send response headers, so the CSP ships as a <meta> tag.
// Build-only: the dev server's HMR/preamble needs inline scripts and ws://.
// Hosts: Convex (data + auth), Google Maps (script, tiles, geocoding, and the
// Roboto/Google Sans fonts its controls load from Google Fonts), and Teller
// (the Transactions page's bank-linking script and the window it opens).
const CSP = [
  "default-src 'self'",
  "script-src 'self' https://maps.googleapis.com https://maps.gstatic.com https://cdn.teller.io",
  "frame-src https://teller.io https://*.teller.io",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob: https:",
  "font-src 'self' data: https://fonts.gstatic.com",
  "worker-src 'self' blob:",
  "connect-src 'self' https://*.convex.cloud wss://*.convex.cloud https://*.convex.site https://maps.googleapis.com https://*.teller.io",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

const cspPlugin = {
  name: 'csp-meta',
  apply: 'build' as const,
  transformIndexHtml: () => [
    { tag: 'meta', injectTo: 'head-prepend' as const, attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP } },
  ],
};

// A stylesheet in <head> holds back all painting until it has downloaded, leaving
// a slow connection on a blank screen. Below index.html's #splash it doesn't, and
// the app's script still waits for it, so the app never shows unstyled.
const splashFirstPlugin = {
  name: 'splash-first',
  transformIndexHtml: {
    order: 'post' as const,
    handler: (html: string) => {
      if (!html.includes('id="splash"')) return html;
      const links = html.match(/[ \t]*<link rel="stylesheet"[^>]*>\n/g) ?? [];
      return links.reduce((out, link) => out.replace(link, '').replace('</body>', () => `${link}  </body>`), html);
    },
  },
};

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), cspPlugin, splashFirstPlugin],
  base: '/phamlab-website/',
  // /pwa is a real page (the app itself uses HashRouter), so GitHub Pages can serve it.
  build: {
    rollupOptions: {
      input: { main: path.resolve(import.meta.dirname, 'index.html'), pwa: path.resolve(import.meta.dirname, 'pwa/index.html') },
    },
  },
  resolve: {
    alias: {
      '@convex': path.resolve(import.meta.dirname, 'src/_generated'),
    },
  },
})
