/**
 * L'éventail, mesuré au pouce.
 *
 * Ce qui décide de la jouabilité sur téléphone n'est pas la taille de la carte
 * mais la **tranche exposée** de chaque carte couverte : c'est elle qu'il faut
 * atteindre pour désigner une carte, et c'est elle qui doit approcher les 44 px
 * du plancher tactile. L'ancienne version fixait la carte à 66 px quelle que
 * soit la largeur de l'écran, ce qui laissait 38 px de tranche sur tous les
 * téléphones, du plus étroit au plus large.
 *
 * Ces tests tiennent trois promesses : la tranche suit l'écran, l'éventail
 * entier tient dans l'écran, et la main ne dépasse jamais du tiers de la
 * hauteur — sans quoi le tapis disparaît sous les cartes.
 */

import { describe, expect, it } from 'vitest';

import { clampBoxSize, fanTransform, fitSpread, pick, trickGeometry } from './layout.js';

/** Les écrans de référence, du plus étroit au plus large. */
const PHONES = [
  { name: 'petit Android', w: 360, h: 800 },
  { name: 'iPhone courant', w: 390, h: 844 },
  { name: 'grand format', w: 430, h: 932 },
];

/**
 * Encombrement d'une main de huit cartes : sept écarts plus une carte entière.
 * C'est la mesure que l'écran doit contenir.
 */
function fanWidth(step: number, card: number): number {
  return step * 7 + card;
}

describe('pick', () => {
  it('donne à la tranche de chaque carte au moins 40 px sur téléphone', () => {
    for (const phone of PHONES) {
      const metrics = pick(phone.w, phone.h);
      expect(metrics.step, phone.name).toBeGreaterThanOrEqual(40);
    }
  });

  it('élargit la tranche quand l’écran s’élargit', () => {
    // L'ancienne version rendait 38 px partout : un iPhone Pro Max n'y gagnait
    // rien sur un petit Android.
    const small = pick(360, 800).step;
    const large = pick(430, 932).step;
    expect(large).toBeGreaterThan(small);
  });

  it('fait tenir l’éventail entier dans la largeur de l’écran', () => {
    for (const phone of PHONES) {
      const metrics = pick(phone.w, phone.h);
      expect(fanWidth(metrics.step, metrics.hand), phone.name).toBeLessThanOrEqual(phone.w);
    }
  });

  it('ne laisse jamais la main manger plus du tiers de la hauteur', () => {
    // En paysage de téléphone, la largeur autorise une carte de 90 px que la
    // hauteur, elle, ne peut pas porter.
    const landscape = pick(844, 390);
    expect(landscape.hand * 1.42).toBeLessThanOrEqual(390 / 3);
    expect(landscape.short).toBe(true);
  });

  it('laisse les grands écrans au format posé', () => {
    expect(pick(1440, 900).compact).toBe(false);
    expect(pick(900, 700).compact).toBe(false);
    expect(pick(1440, 900).short).toBe(false);
  });
});

/**
 * L'encombrement réel d'une carte inclinée, débordement compris.
 *
 * C'est la mesure qui manquait : `fanWidth` comparait des rectangles droits,
 * alors que l'éventail rend des rectangles tournés. Les deux cartes des bouts
 * sortaient de l'écran de cinq à huit pixels selon le format, et la dernière
 * était coupée dans sa tranche — celle qu'on vise.
 */
function tiltedFanWidth(step: number, card: number, spread: number): number {
  const theta = ((spread / 2) * Math.PI) / 180;
  const tilted = card * Math.cos(theta) + card * 1.42 * Math.sin(theta);
  return step * 7 + card + (tilted - card);
}

describe('fitSpread', () => {
  it('garde l’éventail entier dans l’écran, inclinaison comprise', () => {
    for (const phone of PHONES) {
      const m = pick(phone.w, phone.h);
      expect(tiltedFanWidth(m.step, m.hand, m.fanSpread), phone.name).toBeLessThanOrEqual(phone.w);
    }
  });

  it('rend son galbe à l’éventail dès qu’il y a la place', () => {
    // Une main de huit cartes serrées sur un écran large : rien n'empêche
    // l'ouverture maximale, et l'on ne l'ampute pas par principe.
    expect(fitSpread(900, 70, 43)).toBe(38);
  });

  it('aplatit plutôt que de couper', () => {
    // Éventail plus large que l'écran : la seule réponse honnête est zéro.
    expect(fitSpread(300, 90, 50)).toBe(0);
  });

  it('n’ampute jamais la cible du pouce pour sauver le galbe', () => {
    // La tranche reste au-dessus du plancher sur les trois formats : c'est
    // l'ouverture qui a cédé, pas l'écart entre deux cartes.
    for (const phone of PHONES) {
      expect(pick(phone.w, phone.h).step, phone.name).toBeGreaterThanOrEqual(40);
    }
  });
});

describe('fanTransform', () => {
  it('respecte l’ouverture que la mise en page lui donne', () => {
    const flat = fanTransform(0, 8, 70, 43, 0);
    expect(flat.angle).toBe(0);
    const open = fanTransform(0, 8, 70, 43, 38);
    expect(open.angle).toBeCloseTo(-19, 5);
  });


  it('respecte l’écart demandé sur une main pleine', () => {
    const { offset } = fanTransform(3, 8, 70, 43);
    // `offset` est le chevauchement : la tranche visible est ce qui reste.
    expect(70 - offset).toBeCloseTo(43, 5);
  });

  it('étale une main entamée sans la déplier complètement', () => {
    const full = 70 - fanTransform(1, 8, 70, 43).offset;
    const half = 70 - fanTransform(1, 4, 70, 43).offset;
    expect(half).toBeGreaterThan(full);
    expect(half).toBeLessThanOrEqual(70);
  });

  it('pose la carte unique à plat', () => {
    expect(fanTransform(0, 1, 70, 43)).toEqual({ angle: 0, lift: 0, offset: 0 });
  });
});

describe('clampBoxSize', () => {
  it('rend la préférence telle quelle tant que le conteneur n’est pas mesuré', () => {
    expect(clampBoxSize(358, 0, 0)).toBe(358);
  });

  it('se borne à la hauteur du conteneur si elle est la plus étroite — le cas mesuré à 1280×800', () => {
    // Boîte préférée 112 * 3,2 = 358,4 ; ligne du tapis mesurée à 315 px de haut.
    expect(clampBoxSize(112 * 3.2, 600, 315)).toBe(315);
  });

  it('se borne à la largeur du conteneur si elle est la plus étroite', () => {
    expect(clampBoxSize(358, 240, 600)).toBe(240);
  });
});

describe('pick — ultraCompact', () => {
  it('marque ultraCompact sous 360 px, où le libellé de contrat n’a plus la place', () => {
    expect(pick(320, 700).ultraCompact).toBe(true);
    expect(pick(390, 844).ultraCompact).toBe(false);
  });
});

describe('trickGeometry — le pli tient dans sa case', () => {
  const emprise = (g: ReturnType<typeof trickGeometry>) => ({
    // Carte du haut et du bas : écart + demi-hauteur ; gauche et droite :
    // écart + demi-largeur, inclinée de 7° au plus.
    haut: 2 * (g.reach.y + g.card * 0.71),
    large: 2 * (g.reach.x + g.card * 0.5 * Math.cos(0.12) + g.card * 0.71 * Math.sin(0.12)),
  });

  it('contient les quatre cartes posées, sans rien laisser dépasser', () => {
    for (const [w, h] of [
      [600, 600],
      [700, 233],
      [260, 134],
    ] as const) {
      const g = trickGeometry(112, w, h);
      const e = emprise(g);
      expect(e.haut).toBeLessThanOrEqual(Math.min(h, g.box) + 0.5);
      expect(e.large).toBeLessThanOrEqual(Math.min(w, g.box) + 0.5);
    }
  });

  it('rapetisse les cartes quand la case est trop basse', () => {
    expect(trickGeometry(112, 800, 233).card).toBeLessThan(112);
    expect(trickGeometry(112, 800, 800).card).toBe(112);
  });
});
