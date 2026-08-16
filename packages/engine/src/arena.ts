/**
 * Banc d'essai des robots.
 *
 * Fait jouer deux cerveaux l'un contre l'autre sur des donnes identiques et
 * compte les points. Sert à calibrer les réglages de l'IA — seuil de prise,
 * budget de simulation — et surtout à vérifier qu'une modification améliore
 * vraiment le jeu au lieu de simplement le déplacer.
 *
 * L'adversaire de référence est volontairement rudimentaire et figé : il ne
 * sert pas à jouer, il sert d'étalon. Un étalon qui évoluerait avec l'IA ne
 * mesurerait plus rien.
 *
 * Usage, depuis `packages/engine` :
 *   npx tsx src/arena.ts [donnes] [graine] [--miroir]
 *
 * `--miroir` oppose l'IA à sa propre copie : les points ne disent alors plus
 * rien, mais le taux de donnes annulées et de contrats tenus est celui d'une
 * vraie table de robots.
 */

import { chooseBid, chooseCard, handStrength } from './bot.js';
import { pointsOf, strengthOf, suitOf, SUITS, type Card, type Suit } from './cards.js';
import { applyAction, createGame, startNextDeal } from './game.js';
import { legalMoves, masterIndex, partnerOf, teamOf, type Seat } from './rules.js';
import type { GameState, Rng } from './types.js';
import { viewFor, type GameView } from './views.js';

interface Brain {
  name: string;
  bid: (view: GameView, rng: Rng) => { action: 'take' | 'pass'; suit?: Suit };
  card: (view: GameView, rng: Rng) => Card;
}

/** Seuil de prise de l'étalon, dans l'échelle de `handStrength`. */
const REFERENCE_THRESHOLD = 45;

/**
 * L'étalon : il prend sur une main franchement forte, monte quand il peut
 * prendre le pli sans se ruiner, et se défausse au moins cher sinon. C'est le
 * niveau « je connais les règles ».
 */
const REFERENCE: Brain = {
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

const CHALLENGER: Brain = { name: 'robot', bid: chooseBid, card: chooseCard };
const OPPONENT: Brain = process.argv.includes('--miroir')
  ? { ...CHALLENGER, name: 'copie' }
  : REFERENCE;

function cheapest(cards: readonly Card[], cost: (card: Card) => number): Card {
  return cards.reduce((low, card) => (cost(card) < cost(low) ? card : low));
}

/** Générateur déterministe : mêmes donnes pour les deux moitiés du match. */
function mulberry(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Tally {
  points: [number, number];
  deals: number;
  noBid: number;
  takes: [number, number];
  made: [number, number];
}

/** Joue une donne complète ; `brains[équipe]` décide pour les deux sièges. */
function playDeal(state: GameState, brains: [Brain, Brain], rng: Rng, tally: Tally): GameState {
  let current = state;
  while (current.deal.phase !== 'over') {
    const seat = current.deal.turn;
    const brain = brains[teamOf(seat)];
    const view = viewFor(current, seat);
    if (current.deal.phase === 'bidding') {
      const bid = brain.bid(view, rng);
      current = applyAction(
        current,
        bid.action === 'take'
          ? { type: 'take', seat, ...(bid.suit ? { suit: bid.suit } : {}) }
          : { type: 'pass', seat },
      ).state;
    } else {
      current = applyAction(current, { type: 'play', seat, card: brain.card(view, rng) }).state;
    }
  }

  const result = current.deal.result!;
  tally.deals += 1;
  if (result.kind === 'no-bid') {
    tally.noBid += 1;
  } else {
    const takerTeam = teamOf(result.taker!);
    tally.takes[takerTeam] += 1;
    if (result.kind !== 'fail' && result.kind !== 'tie') tally.made[takerTeam] += 1;
    tally.points[0] += result.scored[0];
    tally.points[1] += result.scored[1];
  }
  return current;
}

/** Enchaîne `deals` donnes, `brains[0]` en équipe 0 et `brains[1]` en équipe 1. */
function match(deals: number, brains: [Brain, Brain], seed: number): Tally {
  const tally: Tally = { points: [0, 0], deals: 0, noBid: 0, takes: [0, 0], made: [0, 0] };
  const rng = mulberry(seed);
  // Score cible hors d'atteinte : on veut un nombre de donnes fixe, pas une
  // partie qui s'arrête au premier camp arrivé.
  let state = createGame({ targetScore: 10_000_000, forcedJack: false }, 0, rng).state;
  for (let index = 0; index < deals; index += 1) {
    state = playDeal(state, brains, rng, tally);
    if (index < deals - 1) state = startNextDeal(state, rng).state;
  }
  return tally;
}

function main(): void {
  const numbers = process.argv.slice(2).filter((argument) => !argument.startsWith('--'));
  const deals = Number(numbers[0] ?? 1000);
  const seed = Number(numbers[1] ?? 424242);

  // Deux manches croisées : chaque cerveau joue une fois chaque camp sur les
  // mêmes donnes, pour que la chance de la distribution s'annule.
  const first = match(deals, [CHALLENGER, OPPONENT], seed);
  const second = match(deals, [OPPONENT, CHALLENGER], seed);

  const mine = first.points[0] + second.points[1];
  const theirs = first.points[1] + second.points[0];
  const takes = first.takes[0] + second.takes[1];
  const made = first.made[0] + second.made[1];
  const total = first.deals + second.deals;
  const gap = mine - theirs;

  const percent = (part: number, whole: number): string =>
    whole === 0 ? '—' : `${((100 * part) / whole).toFixed(1)} %`;

  console.log(`${total} donnes, graine ${seed}`);
  console.log(`  ${CHALLENGER.name.padEnd(7)} ${mine} points`);
  console.log(`  ${OPPONENT.name.padEnd(7)} ${theirs} points`);
  console.log(`  écart   ${gap > 0 ? '+' : ''}${gap} (${(gap / total).toFixed(1)} par donne)`);
  console.log(`  donnes annulées : ${percent(first.noBid + second.noBid, total)}`);
  console.log(`  prises ${CHALLENGER.name} : ${takes}, contrats tenus ${percent(made, takes)}`);
}

main();
