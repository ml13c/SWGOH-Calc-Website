import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // Relative asset paths, so the build works at https://ml13c.github.io/SWGOH-Calc-Website/
  // (or any other sub-path) without extra config. Routing uses the URL hash.
  base: './',
  test: {
    environment: 'node',
    include: ['src/**/*.test.{js,jsx}', 'scripts/**/*.test.js'],
  },
});
