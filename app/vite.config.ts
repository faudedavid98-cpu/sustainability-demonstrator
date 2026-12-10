import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Tauri expects a fixed dev port and does not want Vite to clear its output.
export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
  },
  build: {
    // WebView2 on Windows is current Chromium.
    target: 'chrome120',
    sourcemap: false,
    // Loaded from local disk in the kiosk, so bundle size matters little.
    chunkSizeWarningLimit: 2_000,
  },
});
