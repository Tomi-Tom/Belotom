import { fileURLToPath, URL } from 'node:url';

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const resolve = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@belotom/engine': resolve('../engine/src/index.ts'),
      '@': resolve('./src'),
    },
  },
  test: {
    // Le socle de rendu : sans DOM, les deux P0 de la partie 1 — un pli qui
    // déborde de sa rangée, un libellé réduit à un liseré — ne pouvaient être
    // vus par aucun test.
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
  },
  server: {
    // Écoute sur toutes les interfaces : en développement, on veut pouvoir
    // ouvrir la table depuis un téléphone du même réseau.
    host: true,
    port: 5173,
    proxy: {
      '/socket.io': {
        target: 'http://localhost:3001',
        ws: true,
      },
    },
  },
});
