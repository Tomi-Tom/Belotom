import { beforeEach, describe, expect, it } from 'vitest';

import { caseDuPliPrevue, oublierPlis, retenirPli, tapisAutourDuPli, tapisDeLaSalle } from './tapis.js';

/*
 * Cases du pli relevées sous Playwright sur la table en partie (salle de
 * trois robots), aux formats d'ordinateur courants.
 */
const RELEVES: Array<[number, number, { x: number; y: number; w: number; h: number }]> = [
  [1920, 1080, { x: 540, y: 121.5, w: 840, h: 624.6 }],
  [1600, 900, { x: 380, y: 121.5, w: 840, h: 478.7 }],
  [1440, 810, { x: 300, y: 121.5, w: 840, h: 405.7 }],
  [1366, 768, { x: 263, y: 121.5, w: 840, h: 372.3 }],
  [1280, 720, { x: 252, y: 121.5, w: 776, h: 332.8 }],
  [2560, 1440, { x: 860, y: 121.5, w: 840, h: 984.6 }],
  [1024, 768, { x: 252, y: 121.5, w: 520, h: 385 }],
];

describe('le tapis de la salle', () => {
  beforeEach(() => {
    localStorage.clear();
    oublierPlis();
  });

  it.each(RELEVES)('prévoit la case du pli de la table en %i × %i à 2 px près', (W, H, vraie) => {
    const prevue = caseDuPliPrevue(W, H);
    expect(prevue).not.toBeNull();
    for (const cle of ['x', 'y', 'w', 'h'] as const) {
      expect(Math.abs(prevue![cle] - vraie[cle])).toBeLessThanOrEqual(2);
    }
  });

  it("pose le tapis de l'accueil et du salon là où la table le posera", () => {
    for (const [W, H, vraie] of RELEVES) {
      const salle = tapisDeLaSalle(W, H);
      const table = tapisAutourDuPli(vraie, W, H);
      expect(Math.abs(salle.x - table.x)).toBeLessThanOrEqual(2);
      expect(Math.abs(salle.y - table.y)).toBeLessThanOrEqual(2);
      expect(Math.abs(salle.w - table.w)).toBeLessThanOrEqual(3);
      expect(Math.abs(salle.h - table.h)).toBeLessThanOrEqual(3);
    }
  });

  it('retient la case vue en partie pour cette taille de fenêtre', () => {
    const vue = { x: 500, y: 130, w: 900, h: 600 };
    retenirPli(1920, 1080, vue);
    oublierPlis();
    // Relue depuis le stockage, comme à la visite suivante.
    expect(tapisDeLaSalle(1920, 1080)).toEqual(tapisAutourDuPli({ ...vue }, 1920, 1080));
  });

  it('se pose au milieu sur un téléphone', () => {
    const t = tapisDeLaSalle(390, 844);
    expect(t.x + t.w / 2).toBeCloseTo(195);
    expect(t.w).toBe(390 - 14);
  });
});
