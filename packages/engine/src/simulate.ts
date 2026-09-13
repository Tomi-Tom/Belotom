/**
 * Banc d'essai de rythme : combien de donnes faut-il, en moyenne, pour
 * qu'une équipe atteigne un score cible ?
 *
 * Quatre sièges tenus par le même cerveau : les points ne mesurent alors
 * rien, mais le nombre de donnes jusqu'à la cible est une vraie mesure de
 * rythme. Les donnes annulées (personne ne prend) comptent : elles prennent
 * du temps à table aussi.
 *
 * Ce qui fixe le rythme, c'est l'enchère — une donne jouée vaut toujours ses
 * 162 points, seule la part annulée varie — d'où le vrai robot pour prendre
 * ou passer. Le jeu de la carte ne décide que de qui marque : l'étalon de
 * `reference.ts` y suffit, et il joue une partie en quelques millisecondes là
 * où le robot et ses simulations en mettent huit secondes.
 *
 * Le moteur n'est pas modifié ; ce module ne fait que le faire tourner.
 */

import { chooseBid } from './bot.js';
import { applyAction, createGame, startNextDeal } from './game.js';
import { mulberry, REFERENCE } from './reference.js';
import type { GameOptions, Rng } from './types.js';
import { viewFor } from './views.js';

/** Joue une partie complète jusqu'à la cible et rend son nombre de donnes. */
function playOneGame(targetScore: GameOptions['targetScore'], rng: Rng): number {
  let state = createGame({ targetScore, forcedJack: false }, 0, rng).state;
  while (state.status !== 'finished') {
    const seat = state.deal.turn;
    const view = viewFor(state, seat);
    if (state.deal.phase === 'bidding') {
      const bid = chooseBid(view, rng);
      state = applyAction(
        state,
        bid.action === 'take'
          ? { type: 'take', seat, ...(bid.suit ? { suit: bid.suit } : {}) }
          : { type: 'pass', seat },
      ).state;
    } else if (state.deal.phase === 'playing') {
      state = applyAction(state, { type: 'play', seat, card: REFERENCE.card(view, rng) }).state;
    } else {
      state = startNextDeal(state, rng).state;
    }
  }
  return state.dealNumber;
}

/** Moyenne du nombre de donnes jusqu'à la cible, sur `games` parties simulées. */
export function averageDealsToReach(
  targetScore: GameOptions['targetScore'],
  games: number,
  seed: number,
): number {
  const rng = mulberry(seed);
  let total = 0;
  for (let index = 0; index < games; index += 1) {
    total += playOneGame(targetScore, rng);
  }
  return total / games;
}
