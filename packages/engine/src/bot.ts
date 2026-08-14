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
import type { Rng } from './types.js';
import type { GameView } from './views.js';

/** Somme des points d'honneur d'une main si `suit` devenait l'atout. */
function trumpStrength(hand: readonly Card[], suit: Suit): number {
  return hand
    .filter((card) => suitOf(card) === suit)
    .reduce((total, card) => total + pointsOf(card, suit), 0);
}

/** Seuils de prise, en points d'atout dans la main. */
const TAKE_THRESHOLD = { first: 30, second: 28 } as const;
/**
 * Amplitude du flottement appliqué aux seuils.
 *
 * Un seuil fixe se remonte : voir un robot prendre au premier tour révélerait
 * exactement ce qu'il tient. Le flottement ne rend pas le robot meilleur, il
 * l'empêche d'être un livre ouvert.
 */
const THRESHOLD_JITTER = 10;

export function chooseBid(
  view: GameView,
  rng: Rng = Math.random,
): { action: 'take' | 'pass'; suit?: Suit } {
  const turned = view.deal.turnedCard;
  if (!turned) return { action: 'pass' };
  const turnedSuit = suitOf(turned);

  const jitter = (rng() - 0.5) * THRESHOLD_JITTER;

  if (view.deal.round === 1) {
    // La retourne compte : elle rejoindra la main du preneur.
    const strength = trumpStrength([...view.hand, turned], turnedSuit);
    return strength >= TAKE_THRESHOLD.first + jitter ? { action: 'take' } : { action: 'pass' };
  }

  let richest: { suit: Suit; strength: number } | null = null;
  for (const suit of SUITS) {
    if (suit === turnedSuit) continue;
    const strength = trumpStrength(view.hand, suit);
    if (!richest || strength > richest.strength) richest = { suit, strength };
  }
  return richest && richest.strength >= TAKE_THRESHOLD.second + jitter
    ? { action: 'take', suit: richest.suit }
    : { action: 'pass' };
}

export function chooseCard(view: GameView, rng: Rng = Math.random): Card {
  const { deal, playable } = view;
  const trump = deal.trump;
  if (playable.length === 0) throw new Error('Aucune carte jouable');
  if (playable.length === 1 || trump === null) return playable[0]!;

  const value = (card: Card): number => pointsOf(card, trump);
  const strength = (card: Card): number => strengthOf(card, trump);

  if (deal.trick.length === 0) {
    // À l'entame, on sort ses cartes sûres : as et dix hors atout.
    const safe = playable.filter((card) => suitOf(card) !== trump && value(card) >= 10);
    if (safe.length > 0) return best(safe, value, rng);
    return best(playable, (card) => -strength(card), rng);
  }

  const master = deal.trick[masterIndex(deal.trick, trump)]!;
  const pot = deal.trick.reduce((total, played) => total + value(played.card), 0);

  if (master.seat === partnerOf(view.seat)) {
    // Le partenaire tient le pli : on lui donne des points sans se démunir.
    const gifts = playable.filter((card) => suitOf(card) !== trump);
    return best(gifts.length > 0 ? gifts : playable, value, rng);
  }

  const led = suitOf(deal.trick[0]!.card);
  const winning = playable.filter((card) => beats(card, master.card, led, trump));
  // On ne dépense une carte maîtresse que si le pli en vaut la peine, ou si
  // l'on n'a de toute façon que des cartes gagnantes.
  if (winning.length > 0 && (pot >= 10 || winning.length === playable.length)) {
    return best(winning, (card) => -strength(card), rng);
  }
  return best(playable, (card) => -(value(card) * 100 + strength(card)), rng);
}

/**
 * Meilleure carte selon `score`, au hasard entre ex æquo.
 *
 * Départager toujours dans le même sens rendrait la main du robot lisible :
 * entre deux cartes de valeur égale, le choix ne doit rien apprendre.
 */
function best(cards: readonly Card[], score: (card: Card) => number, rng: Rng): Card {
  let top = -Infinity;
  let ties: Card[] = [];
  for (const card of cards) {
    const value = score(card);
    if (value > top) {
      top = value;
      ties = [card];
    } else if (value === top) {
      ties.push(card);
    }
  }
  return ties[Math.floor(rng() * ties.length)] ?? cards[0]!;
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
