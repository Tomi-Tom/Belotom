/**
 * Quelle transition pour une carte de la main, et quand.
 *
 * Trois situations, et une seule règle à retenir : **le délai de distribution
 * ne vaut que pour la distribution**. Il était appliqué à toutes les animations
 * de la carte, ce qui se payait au moment le plus visible du jeu — le second
 * tour d'enchères, où survoler une couleur réordonne la main. Chaque carte
 * attendait alors son rang de service, jusqu'à quatre dixièmes de seconde,
 * avant de bouger : l'éventail se réorganisait par saccades au lieu de glisser.
 *
 * Cette décision vit ici plutôt que dans le JSX parce qu'elle est la seule du
 * composant qu'on puisse se tromper en écrivant, et la seule qu'on puisse
 * vérifier sans navigateur.
 */

import type { Transition } from 'motion/react';

import { dealDelay, SPRING } from '../anim/tokens.js';

/** Temps que met une main à quitter l'écran avant une redonne. */
export const CLEAR_MS = 260;

export interface HandPhase {
  /** La main s'efface : une nouvelle donne arrive. */
  clearing: boolean;
  /** La donne courante est encore en train d'être servie. */
  dealing: boolean;
}

/**
 * Le type vient de Motion, pas d'une copie locale.
 *
 * Décrire soi-même la forme d'une transition paraît plus simple et diverge à la
 * première option ajoutée : autant laisser la bibliothèque dire ce qu'elle
 * accepte.
 */
export type CardTransition = Transition;

/**
 * La transition d'une carte, selon la phase.
 *
 * `index` est le rang de la carte dans l'éventail, `dealOrder` celui du joueur
 * dans l'ordre de service.
 */
export function cardTransition(
  phase: HandPhase,
  index: number,
  dealOrder: number,
): CardTransition {
  if (phase.clearing) {
    // Les cartes partent presque ensemble, avec juste assez de décalage pour
    // qu'on lise un ramassage plutôt qu'un effacement.
    return { duration: CLEAR_MS / 1000, ease: [0.4, 0, 1, 1] as const, delay: index * 0.012 };
  }
  if (phase.dealing) return { ...SPRING.card, delay: dealDelay(dealOrder, index) };
  return { ...SPRING.card };
}

/** Vrai si cette transition fera attendre la carte avant de bouger. */
export function hasDelay(transition: CardTransition): boolean {
  const delay = 'delay' in transition ? transition.delay : 0;
  return typeof delay === 'number' && delay > 0;
}

/** Le délai d'une transition, ou zéro. Sert aux tests et à rien d'autre. */
export function delayOf(transition: CardTransition): number {
  const delay = 'delay' in transition ? transition.delay : 0;
  return typeof delay === 'number' ? delay : 0;
}
