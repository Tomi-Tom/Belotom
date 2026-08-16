/**
 * La transition d'une carte de la main.
 *
 * Le défaut corrigé ici ne se voyait pas dans le code : le délai de
 * distribution s'appliquait à *toutes* les animations, et il fallait survoler
 * une couleur au second tour d'enchères pour s'en apercevoir. Un test le tient
 * désormais à la place de l'œil.
 */

import { describe, expect, it } from 'vitest';

import { dealDelay } from '../anim/tokens.js';
import { CLEAR_MS, cardTransition, delayOf, hasDelay } from './handAnimation.js';

const SERVED = { clearing: false, dealing: false };
const DEALING = { clearing: false, dealing: true };
const CLEARING = { clearing: true, dealing: false };

describe('cardTransition', () => {
  it('échelonne les cartes pendant la distribution', () => {
    // C'est là, et seulement là, que le délai a un sens : les cartes arrivent
    // une par une, joueur après joueur.
    for (let index = 0; index < 8; index += 1) {
      expect(delayOf(cardTransition(DEALING, index, 2))).toBe(dealDelay(2, index));
    }
    expect(hasDelay(cardTransition(DEALING, 4, 3))).toBe(true);
  });

  it('ne fait plus attendre une fois la main servie', () => {
    // Le réordonnancement du second tour d'enchères passe par ici : une carte
    // qui attend son rang de service avant de glisser donne une main qui se
    // réorganise par saccades.
    for (let index = 0; index < 8; index += 1) {
      expect(hasDelay(cardTransition(SERVED, index, 3))).toBe(false);
    }
  });

  it('garde le même ressort dans les deux cas', () => {
    // Seul le délai change : la carte doit bouger de la même façon, qu'elle
    // arrive du paquet ou qu'elle se replace dans l'éventail.
    const dealt = cardTransition(DEALING, 3, 1) as Record<string, unknown>;
    const settled = cardTransition(SERVED, 3, 1) as Record<string, unknown>;
    expect(settled.stiffness).toBe(dealt.stiffness);
    expect(settled.damping).toBe(dealt.damping);
  });

  it('sort la main d’un bloc avant une redonne', () => {
    const first = cardTransition(CLEARING, 0, 0) as Record<string, unknown>;
    expect(first.duration).toBe(CLEAR_MS / 1000);
    // Un décalage existe — on doit lire un ramassage — mais il reste très
    // inférieur à la durée du départ, sinon la dernière carte traîne.
    expect(delayOf(cardTransition(CLEARING, 7, 0))).toBeGreaterThan(
      delayOf(cardTransition(CLEARING, 0, 0)),
    );
    expect(delayOf(cardTransition(CLEARING, 7, 0))).toBeLessThan(CLEAR_MS / 1000 / 2);
  });

  it('quitte l’écran plus vite qu’une distribution complète', () => {
    // La disparition s'ajoute au temps de la donne suivante : elle doit se
    // faire oublier.
    expect(CLEAR_MS).toBeLessThan(dealDelay(3, 4) * 1000);
  });
});
