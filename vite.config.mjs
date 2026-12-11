import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Content-Security-Policy injected ONLY in the production build.
// (In dev, the React Fast-Refresh plugin needs an inline script, so we skip it.)
const csp = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "connect-src 'self'",
].join('; ');

const cspPlugin = () => ({
  name: 'inject-csp',
  apply: 'build',
  transformIndexHtml(html) {
    return html.replace(
      '<head>',
      `<head>\n    <meta http-equiv="Content-Security-Policy" content="${csp}" />`
    );
  },
});

export default defineConfig({
  // './' makes asset paths relative so the built app works when loaded via file://
  base: './',
  plugins: [react(), cspPlugin()],
  server: {
    host: '127.0.0.1', // fixed IPv4 → avoids the localhost/::1 mismatch on Windows
    port: 5173,
    strictPort: true, // fail instead of silently switching port (Electron expects 5173)
  },
  build: { outDir: 'dist', emptyOutDir: true },
});
