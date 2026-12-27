import { describe, expect, it } from 'vitest';

import { gesteJoue, mesuresPoche, placerMain, POUCE, RAPPORT } from './placement.js';

const ECRANS: [number, number][] = [
  [390, 844],
  [390, 664],
  [360, 640],
  [320, 568],
  [430, 932],
  [844, 390],
  [667, 331],
];

describe('la main du téléphone', () => {
  for (const [w, h] of ECRANS) {
    const m = mesuresPoche(w, h);
    for (let n = 1; n <= 8; n += 1) {
      it(`${w}×${h}, ${n} cartes : tient dans l'écran, chaque carte sous le pouce`, () => {
        const places = placerMain(n, m);
        expect(places).toHaveLength(n);
        for (const [i, p] of places.entries()) {
          expect(p.x).toBeGreaterThanOrEqual(-0.5);
          expect(p.x + m.carte).toBeLessThanOrEqual(m.main + 0.5);
          // Largeur laissée visible par la voisine du même rang.
          const voisine = places[i + 1];
          if (voisine && voisine.rang === p.rang) expect(voisine.x - p.x).toBeGreaterThanOrEqual(POUCE);
          // Hauteur laissée visible par le rang de devant.
          if (p.rang === 0) expect(m.bande - p.y).toBeGreaterThanOrEqual(POUCE - 2);
        }
      });
    }
    it(`${w}×${h} : la main laisse les deux tiers de l'écran à la table`, () => {
      expect(m.hauteurMain).toBeLessThanOrEqual(h * 0.34);
      expect(m.carte * RAPPORT).toBeLessThan(h * 0.4);
    });
  }

  it('garde l’ordre de lecture : rang de derrière puis rang de devant, de gauche à droite', () => {
    const places = placerMain(8, mesuresPoche(390, 664));
    expect(places.map((p) => p.rang)).toEqual([0, 0, 0, 0, 1, 1, 1, 1]);
    expect(placerMain(7, mesuresPoche(320, 568)).map((p) => p.rang)).toEqual([0, 0, 0, 1, 1, 1, 1]);
    expect(placerMain(4, mesuresPoche(390, 664)).every((p) => p.rang === 1)).toBe(true);
  });
});

describe('poser une carte sur le tapis', () => {
  it('portée assez haut, elle est jouée', () => {
    expect(gesteJoue({ dx: 40, dy: -90, vy: 0 })).toBe(true);
  });
  it('lancée d’un coup sec vers le haut, aussi', () => {
    expect(gesteJoue({ dx: 5, dy: -45, vy: -0.9 })).toBe(true);
  });
  it('un petit mouvement, un glissement de côté ou un retour ne jouent rien', () => {
    expect(gesteJoue({ dx: 4, dy: -20, vy: -0.9 })).toBe(false);
    expect(gesteJoue({ dx: 90, dy: -45, vy: -0.9 })).toBe(false);
    expect(gesteJoue({ dx: 0, dy: -45, vy: -0.1 })).toBe(false);
    expect(gesteJoue({ dx: 0, dy: -110, vy: 0.8 })).toBe(false);
  });
});
