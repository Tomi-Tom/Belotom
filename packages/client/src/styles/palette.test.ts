/**
 * La palette est une donnée statique : un test de contenu de fichier dit
 * exactement ce qu'un test de rendu dirait ici, sans monter de navigateur.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

describe('palette « dernière table »', () => {
  it('remplace la palette casino par les cinq couleurs retenues', () => {
    // `import.meta.url` est une adresse http sous Vite : on part du dossier du
    // paquet, que vitest pose en répertoire courant.
    const css = readFileSync(join(process.cwd(), 'src/styles/index.css'), 'utf8');
    for (const hex of ['#151A18', '#28483C', '#C98F3C', '#EDE6D6', '#B8332C']) {
      expect(css.toUpperCase()).toContain(hex);
    }
    expect(css).not.toContain('#06211c');
  });
});
