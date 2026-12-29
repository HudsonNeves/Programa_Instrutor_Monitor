import { defineConfig } from 'vite';
export default defineConfig({
  server: { proxy: { '/api': { target: 'http://127.0.0.1:3334', changeOrigin: false } } },
  build: { chunkSizeWarningLimit: 850 },
});
