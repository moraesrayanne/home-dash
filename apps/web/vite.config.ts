import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const server = 'http://127.0.0.1:3000';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      // Object form on purpose: the short form ('/api': server) turns on `changeOrigin`, which
      // rewrites `Host`, and the server then refuses every write because `Origin` differs from it.
      '/api': { target: server },
      '/ws': { target: server, ws: true },
    },
  },
});
