/**
 * Obligations de jeu et résolution des plis.
 *
 * Ces règles sont les mêmes côté serveur (autorité) et côté client (grisage
 * des cartes injouables) : le moteur est volontairement pur et sans état.
 */

import { type Card, type Suit, isTrump, strengthOf, suitOf, pointsOf } from './cards.js';

export type Seat = 0 | 1 | 2 | 3;
export const SEATS: readonly Seat[] = [0, 1, 2, 3];

/** Les équipes sont fixes : sièges 0 & 2 contre sièges 1 & 3. */
export type TeamId = 0 | 1;

export function teamOf(seat: Seat): TeamId {
  return (seat % 2) as TeamId;
}

export function partnerOf(seat: Seat): Seat {
  return ((seat + 2) % 4) as Seat;
}

/**
 * Siège suivant dans l'ordre de jeu : la parole, le service et le jeu
 * enchaînent 0 → 1 → 2 → 3.
 *
 * Le moteur ignore l'écran. C'est le client (`lib/layout.ts`) qui place les
 * sièges : le siège n + 1 y apparaît **à gauche** du siège n, la table tourne
 * donc dans le sens des aiguilles d'une montre (décision D1 de
 * `docs/RULES.md`). La règle FFB et l'usage des clubs sont anti-horaires (le
 * voisin de droite joue après soi) : le choix entre les deux est ouvert, et ne
 * toucherait que l'affichage.
 */
export function nextSeat(seat: Seat): Seat {
  return ((seat + 1) % 4) as Seat;
}

export interface PlayedCard {
  seat: Seat;
  card: Card;
}

/**
 * Indice, dans `cards`, de la carte qui domine actuellement le pli.
 * Un pli est remporté par le plus fort atout joué, sinon par la plus forte
 * carte de la couleur demandée.
 */
export function masterIndex(cards: readonly PlayedCard[], trump: Suit): number {
  if (cards.length === 0) return -1;
  const led = suitOf(cards[0]!.card);
  let best = 0;
  for (let i = 1; i < cards.length; i += 1) {
    const candidate = cards[i]!.card;
    const current = cards[best]!.card;
    const candidateIsTrump = isTrump(candidate, trump);
    const currentIsTrump = isTrump(current, trump);
    if (candidateIsTrump && !currentIsTrump) {
      best = i;
    } else if (candidateIsTrump === currentIsTrump) {
      const relevantSuit = currentIsTrump ? trump : led;
      if (suitOf(candidate) === relevantSuit && strengthOf(candidate, trump) > strengthOf(current, trump)) {
        best = i;
      }
    }
  }
  return best;
}

/** Siège qui remporte un pli complet (ou qui est maître d'un pli en cours). */
export function trickWinner(cards: readonly PlayedCard[], trump: Suit): Seat {
  const index = masterIndex(cards, trump);
  if (index < 0) throw new Error('Pli vide : aucun gagnant');
  return cards[index]!.seat;
}

export function trickPoints(cards: readonly PlayedCard[], trump: Suit): number {
  return cards.reduce((total, played) => total + pointsOf(played.card, trump), 0);
}

/**
 * Cartes que `hand` peut légalement jouer sur le pli en cours.
 *
 * Arbre de décision (belote classique) :
 *  1. entame libre ;
 *  2. couleur demandée en main -> obligation de fournir ;
 *     - si la couleur demandée est l'atout, obligation de monter au-dessus du
 *       plus fort atout déjà joué, sauf si l'on ne peut pas ;
 *  3. sinon, si le partenaire est maître -> défausse libre ;
 *  4. sinon, obligation de couper si l'on a de l'atout ;
 *     - si un adversaire a déjà coupé, obligation de surcouper ;
 *     - si l'on ne peut pas surcouper, obligation de sous-couper (« pisser ») :
 *       on doit poser un atout inférieur plutôt que se défausser ;
 *  5. sinon (aucun atout) -> défausse libre.
 *
 * Voir `docs/RULES.md` §6.3 : chaque branche y est justifiée par le règlement
 * FFB. Les deux subtilités les plus souvent mal implémentées sont l'obligation
 * de monter à l'atout **y compris sur son partenaire** (règle 2) et le
 * caractère obligatoire de la sous-coupe (règle 4).
 */
export function legalMoves(
  hand: readonly Card[],
  trick: readonly PlayedCard[],
  trump: Suit,
  seat: Seat,
): Card[] {
  if (hand.length === 0) return [];
  if (trick.length === 0) return [...hand];

  const led = suitOf(trick[0]!.card);
  const sameSuit = hand.filter((card) => suitOf(card) === led);

  if (led === trump) {
    if (sameSuit.length === 0) return [...hand];
    const highest = highestTrumpStrength(trick, trump);
    const higher = sameSuit.filter((card) => strengthOf(card, trump) > highest);
    return higher.length > 0 ? higher : sameSuit;
  }

  if (sameSuit.length > 0) return sameSuit;

  const master = trick[masterIndex(trick, trump)]!;
  if (master.seat === partnerOf(seat)) return [...hand];

  const trumps = hand.filter((card) => isTrump(card, trump));
  if (trumps.length === 0) return [...hand];

  const highest = highestTrumpStrength(trick, trump);
  if (highest === 0) return trumps;

  const higher = trumps.filter((card) => strengthOf(card, trump) > highest);
  return higher.length > 0 ? higher : trumps;
}

export function isLegalMove(
  hand: readonly Card[],
  trick: readonly PlayedCard[],
  trump: Suit,
  seat: Seat,
  card: Card,
): boolean {
  return legalMoves(hand, trick, trump, seat).includes(card);
}

/** Force du plus fort atout déjà posé sur le pli, ou 0 si aucun. */
function highestTrumpStrength(trick: readonly PlayedCard[], trump: Suit): number {
  let highest = 0;
  for (const played of trick) {
    if (isTrump(played.card, trump)) {
      highest = Math.max(highest, strengthOf(played.card, trump));
    }
  }
  return highest;
}
