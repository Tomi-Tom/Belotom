/**
 * Joueur automatique.
 *
 * Le robot ne décide qu'à partir d'une `GameView` : exactement ce qu'un humain
 * assis à sa place verrait. Il ne peut donc pas tricher, et la même fonction
 * sert au serveur comme aux scripts de test.
 *
 * L'ambition est modeste : prendre quand la main le justifie, sortir ses
 * cartes sûres, laisser les points au partenaire maître et ne pas gaspiller
 * ses atouts. De quoi compléter une table, pas de quoi gagner un tournoi.
 */

import { pointsOf, strengthOf, suitOf, SUITS, type Card, type Suit } from './cards.js';
import { masterIndex, partnerOf } from './rules.js';
import type { GameView } from './views.js';

/** Somme des points d'honneur d'une main si `suit` devenait l'atout. */
function trumpStrength(hand: readonly Card[], suit: Suit): number {
  return hand
    .filter((card) => suitOf(card) === suit)
    .reduce((total, card) => total + pointsOf(card, suit), 0);
}

/** Seuils de prise, en points d'atout dans la main. */
const TAKE_THRESHOLD = { first: 30, second: 28 } as const;

export function chooseBid(view: GameView): { action: 'take' | 'pass'; suit?: Suit } {
  const turned = view.deal.turnedCard;
  if (!turned) return { action: 'pass' };
  const turnedSuit = suitOf(turned);

  if (view.deal.round === 1) {
    // La retourne compte : elle rejoindra la main du preneur.
    const strength = trumpStrength([...view.hand, turned], turnedSuit);
    return strength >= TAKE_THRESHOLD.first ? { action: 'take' } : { action: 'pass' };
  }

  let best: { suit: Suit; strength: number } | null = null;
  for (const suit of SUITS) {
    if (suit === turnedSuit) continue;
    const strength = trumpStrength(view.hand, suit);
    if (!best || strength > best.strength) best = { suit, strength };
  }
  return best && best.strength >= TAKE_THRESHOLD.second
    ? { action: 'take', suit: best.suit }
    : { action: 'pass' };
}

export function chooseCard(view: GameView): Card {
  const { deal, playable } = view;
  const trump = deal.trump;
  if (playable.length === 0) throw new Error('Aucune carte jouable');
  if (playable.length === 1 || trump === null) return playable[0]!;

  const value = (card: Card): number => pointsOf(card, trump);
  const strength = (card: Card): number => strengthOf(card, trump);

  if (deal.trick.length === 0) {
    // À l'entame, on sort ses cartes sûres : as et dix hors atout.
    const safe = playable.filter((card) => suitOf(card) !== trump && value(card) >= 10);
    if (safe.length > 0) return [...safe].sort((a, b) => value(b) - value(a))[0]!;
    return [...playable].sort((a, b) => strength(a) - strength(b))[0]!;
  }

  const master = deal.trick[masterIndex(deal.trick, trump)]!;
  const pot = deal.trick.reduce((total, played) => total + value(played.card), 0);

  if (master.seat === partnerOf(view.seat)) {
    // Le partenaire tient le pli : on lui donne des points sans se démunir.
    const gifts = playable.filter((card) => suitOf(card) !== trump);
    const pool = gifts.length > 0 ? gifts : playable;
    return [...pool].sort((a, b) => value(b) - value(a))[0]!;
  }

  const led = suitOf(deal.trick[0]!.card);
  const winning = playable.filter((card) => beats(card, master.card, led, trump));
  // On ne dépense une carte maîtresse que si le pli en vaut la peine, ou si
  // l'on n'a de toute façon que des cartes gagnantes.
  if (winning.length > 0 && (pot >= 10 || winning.length === playable.length)) {
    return [...winning].sort((a, b) => strength(a) - strength(b))[0]!;
  }
  return [...playable].sort((a, b) => value(a) - value(b) || strength(a) - strength(b))[0]!;
}

/** `card` bat-elle la carte maîtresse du pli ? */
function beats(card: Card, master: Card, led: Suit, trump: Suit): boolean {
  const cardIsTrump = suitOf(card) === trump;
  const masterIsTrump = suitOf(master) === trump;
  if (cardIsTrump !== masterIsTrump) return cardIsTrump;
  if (!cardIsTrump && suitOf(card) !== led) return false;
  return strengthOf(card, trump) > strengthOf(master, trump);
}

/** Temps de réflexion simulé, pour que la table respire. */
export function thinkingDelay(rng: () => number): number {
  return 700 + Math.floor(rng() * 900);
}
