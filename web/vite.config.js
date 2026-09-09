import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // GitHub Pages serves this project under /game-arena-server/, not the
  // domain root, so asset URLs need that base path baked in for that build.
  base: process.env.GITHUB_PAGES ? '/game-arena-server/' : '/',
  plugins: [react()],
  server: { port: 5173 },
});
