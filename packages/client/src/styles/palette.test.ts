/**
 * La palette est une donnée statique : un test de contenu de fichier dit
 * exactement ce qu'un test de rendu dirait ici, sans monter de navigateur.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

describe('palette « Le Bistrot »', () => {
  it('porte les cinq couleurs du Bistrot : chêne, tapis, crème, ardoise, ocre', () => {
    // `import.meta.url` est une adresse http sous Vite : on part du dossier du
    // paquet, que vitest pose en répertoire courant.
    const css = readFileSync(join(process.cwd(), 'src/styles/index.css'), 'utf8');
    for (const hex of ['#5B3A22', '#6E2328', '#EFE3C8', '#2C3230', '#D9A441']) {
      expect(css.toUpperCase()).toContain(hex);
    }
    expect(css).not.toContain('#06211c');
  });
});
