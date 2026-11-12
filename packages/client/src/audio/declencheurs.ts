/**
 * Ce qui fait du bruit, et quand.
 *
 * Les gestes qui se voient dans une animation (une carte qui se pose, une carte
 * servie, le pli qui se regroupe) sonnent depuis cette animation. Ceux qui se
 * voient au moment où une étape s'affiche — une bulle « Passe », le halo du
 * preneur, la pastille « Belote ! », le paquet qui repart — sonnent ici, au
 * moment où la file d'affichage applique l'étape, et pas à la réception
 * réseau : la file a souvent plusieurs secondes de retard sur le serveur.
 *
 * Tous les joueurs sonnent, pas seulement soi : on entend la table.
 */

import type { CompletedTrick, GameEvent, Seat } from '@belotom/engine';

import type { TrickPhase } from '../anim/tokens.js';
import * as sons from './bruitages.js';

/** Un pli fait huit tours ; le dernier rapporte le dix de der. */
const DERNIER_PLI = 7;

/** Les sons d'une étape que la file d'affichage vient d'appliquer. */
export function sonsDeLEtape(events: readonly GameEvent[], mySeat: Seat | null | undefined): void {
  for (const event of events) {
    switch (event.type) {
      case 'deal-start':
        sons.battage();
        break;
      case 'bid':
        // « Je prends » sonne avec le contrat, qui suit dans la même étape ;
        // le valet forcé n'est pas une parole.
        if (!event.taken && !event.forced) sons.passe(sons.panDe(event.seat, mySeat));
        break;
      case 'contract':
        sons.prise(sons.panDe(event.taker, mySeat));
        break;
      case 'belote':
        sons.belote(event.step, sons.panDe(event.seat, mySeat));
        break;
      default:
        break;
    }
  }
}

/**
 * Les sons d'un pli maintenu au centre, à chacun de ses temps (voir
 * `trickBeats` dans `lib/store`) :
 *
 * - `read` — au huitième pli, le badge « +10 de der » apparaît au centre du
 *   tapis : les jetons s'entrechoquent (pas au capot, où le badge n'est pas
 *   montré : le dernier pli y vaut cent, et « Capot ! » le dit) ;
 * - `gather` — les cartes glissent vers le gagnant : le pli est poussé.
 */
export function sonsDuPli(
  phase: TrickPhase | null,
  trick: CompletedTrick | null,
  mySeat: Seat | null | undefined,
  capot = false,
): void {
  if (!trick) return;
  const pan = sons.panDe(trick.winner, mySeat);
  if (phase === 'read' && trick.index === DERNIER_PLI && !capot) sons.dixDeDer(pan);
  if (phase === 'gather') sons.ramasse(pan);
}
