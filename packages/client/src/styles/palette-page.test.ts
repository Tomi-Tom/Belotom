/**
 * La palette de la page, hors de React.
 *
 * La tâche 5.1 a remplacé la palette casino par « la dernière table », mais
 * `index.html` n'est pas un composant : ni le typecheck, ni les tests de
 * rendu, ni l'audit mobile ne le regardent. Il portait donc encore le vert
 * émeraude d'avant — `#0d2b21` en `theme-color`, un carré `#0e3a31` et un
 * pique `#c9a227` en favicon.
 *
 * Ce n'est pas un détail : sur téléphone, `theme-color` peint la barre du
 * navigateur autour de la page. Le joueur voyait la salle éteinte encadrée
 * d'un vert de tapis de casino, et l'onglet portait la couleur d'avant.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const PAGE = () => readFileSync(join(process.cwd(), 'index.html'), 'utf8');

/** Les cinq couleurs retenues par la tâche 5.1, telles que le plan les écrit. */
const DERNIERE_TABLE = {
  salle: '#120b07',
  feutre: '#6e2328',
  craie: '#efe3c8',
  laiton: '#d9a441',
  cerise: '#b3302a',
};

/** Ce que la palette casino portait avant la tâche 5.1, et qui ne doit pas revenir. */
const CASINO = ['#0d2b21', '#0e3a31', '#c9a227', '#04211a', '#0d8f5f', '#8bffc8'];

describe('palette de la page', () => {
  it('peint la barre du navigateur avec la salle éteinte', () => {
    const html = PAGE();
    const theme = /<meta name="theme-color" content="([^"]+)"/.exec(html);
    expect(theme?.[1]?.toLowerCase()).toBe(DERNIERE_TABLE.salle);
  });

  /* La favicone est un SVG en `data:`, donc échappé : `#` s'y écrit `%23`. */
  it('dessine la favicone en tapis bordeaux et ocre', () => {
    const html = PAGE().toLowerCase();
    expect(html).toContain(`%23${DERNIERE_TABLE.feutre.slice(1)}`);
    expect(html).toContain(`%23${DERNIERE_TABLE.laiton.slice(1)}`);
  });

  it('ne laisse revenir aucune couleur de la palette casino', () => {
    const html = PAGE().toLowerCase();
    for (const couleur of CASINO) {
      expect(html).not.toContain(couleur);
      expect(html).not.toContain(couleur.replace('#', '%23'));
    }
  });
});
