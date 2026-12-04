import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Vite config tuned for Tauri: fixed dev port, no clobbering the terminal.
export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  // When these screens were built: shown as the version on the website (the apps show their own numbers).
  define: { __BUILD_DATE__: JSON.stringify(new Date().toISOString()) },
  server: {
    port: 1420,
    strictPort: true,
  },
});
