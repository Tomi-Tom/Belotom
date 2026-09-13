/**
 * L'étalon : un cerveau volontairement rudimentaire et figé. Il ne sert pas
 * à jouer, il sert de point de comparaison — pour `arena.ts`, qui mesure
 * l'IA contre lui, et pour `simulate.ts`, qui a besoin d'un joueur de cartes
 * bon marché pour enchaîner des centaines de parties. Un étalon qui
 * évoluerait avec l'IA ne mesurerait plus rien.
 */

import { handStrength } from './bot.js';
import { pointsOf, strengthOf, suitOf, SUITS, type Card, type Suit } from './cards.js';
import { masterIndex, partnerOf } from './rules.js';
import type { Rng } from './types.js';
import type { GameView } from './views.js';

export interface Brain {
  name: string;
  bid: (view: GameView, rng: Rng) => { action: 'take' | 'pass'; suit?: Suit };
  card: (view: GameView, rng: Rng) => Card;
}

/** Seuil de prise de l'étalon, dans l'échelle de `handStrength`. */
const REFERENCE_THRESHOLD = 45;

function cheapest(cards: readonly Card[], cost: (card: Card) => number): Card {
  return cards.reduce((low, card) => (cost(card) < cost(low) ? card : low));
}

/**
 * L'étalon prend sur une main franchement forte, monte quand il peut prendre
 * le pli sans se ruiner, et se défausse au moins cher sinon. C'est le niveau
 * « je connais les règles ».
 */
export const REFERENCE: Brain = {
  name: 'étalon',
  bid: (view) => {
    const turned = view.deal.turnedCard;
    if (!turned) return { action: 'pass' };
    const turnedSuit = suitOf(turned);
    if (view.deal.round === 1) {
      return handStrength([...view.hand, turned], turnedSuit) >= REFERENCE_THRESHOLD
        ? { action: 'take' }
        : { action: 'pass' };
    }
    let best: { suit: Suit; strength: number } | null = null;
    for (const suit of SUITS) {
      if (suit === turnedSuit) continue;
      const strength = handStrength([...view.hand, turned], suit);
      if (!best || strength > best.strength) best = { suit, strength };
    }
    return best && best.strength >= REFERENCE_THRESHOLD
      ? { action: 'take', suit: best.suit }
      : { action: 'pass' };
  },
  card: (view) => {
    const trump = view.deal.trump!;
    const { trick } = view.deal;
    const cost = (card: Card): number =>
      pointsOf(card, trump) + strengthOf(card, trump) * (suitOf(card) === trump ? 2 : 1);
    if (trick.length === 0) return cheapest(view.playable, cost);

    const master = trick[masterIndex(trick, trump)]!;
    if (master.seat === partnerOf(view.seat)) {
      return view.playable.reduce((top, card) =>
        pointsOf(card, trump) > pointsOf(top, trump) ? card : top,
      );
    }
    const led = suitOf(trick[0]!.card);
    const winners = view.playable.filter((card) => {
      const cardIsTrump = suitOf(card) === trump;
      const masterIsTrump = suitOf(master.card) === trump;
      if (cardIsTrump !== masterIsTrump) return cardIsTrump;
      if (!cardIsTrump && suitOf(card) !== led) return false;
      return strengthOf(card, trump) > strengthOf(master.card, trump);
    });
    return winners.length > 0 ? cheapest(winners, cost) : cheapest(view.playable, cost);
  },
};

/** Générateur déterministe : mêmes donnes à graine égale. */
export function mulberry(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
