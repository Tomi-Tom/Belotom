import { fileURLToPath, URL } from 'node:url';

import tailwindcss from '@tailwindcss/vite';
import { configVitestRendu } from '@tombp/arcade/test';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const resolve = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig(
  // Le socle de rendu de la collection : jsdom, `globals`, et la mise en scène
  // commune (doublures de `matchMedia` et d'`AudioContext`, nettoyage entre
  // deux tests). Sans DOM, les deux P0 de la partie 1 — un pli qui déborde de
  // sa rangée, un libellé réduit à un liseré — ne pouvaient être vus par aucun
  // test.
  configVitestRendu({
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@belotom/engine': resolve('../engine/src/index.ts'),
        '@': resolve('./src'),
      },
    },
    test: {
      setupFiles: ['./src/test/setup.ts'],
      server: {
        deps: {
          // Le `dist/` du paquet importe ses modules sans extension (`./fiches`) :
          // Node seul ne sait pas les résoudre, Vite si. On lui confie donc le
          // paquet au lieu de le laisser à Node, comme pour tout `node_modules`.
          inline: ['@tombp/arcade'],
        },
      },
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
  }),
);
