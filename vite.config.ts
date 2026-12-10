import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Plugin } from 'vite';

/** Content Security Policy for the static build (GitHub Pages cannot send headers). */
function csp(apiUrl: string): Plugin {
  const api = apiUrl ? new URL(apiUrl).origin : '';
  const policy = [
    "default-src 'self'",
    "script-src 'self' 'wasm-unsafe-eval'",
    "worker-src 'self' blob:",
    `connect-src 'self' data: blob: ${api}`,
    "img-src 'self' data: blob:",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data: blob:",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ');
  return {
    name: 'csp',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: policy },
        injectTo: 'head-prepend',
      },
    ],
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd());
  return {
    // GitHub Pages serves the app from /<repository>/; CI passes VITE_BASE.
    base: process.env.VITE_BASE ?? '/pdf-insight/',
    plugins: [react(), csp(env.VITE_API_URL ?? '')],
  };
});
