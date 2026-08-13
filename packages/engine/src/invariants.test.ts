import { describe, expect, it } from 'vitest';

import { pointsOf, TOTAL_CARD_POINTS, type Card } from './cards.js';
import { applyAction, createGame, playableCards, startNextDeal } from './game.js';
import { teamOf, type Seat } from './rules.js';
import type { GameStep, Rng } from './types.js';

function seeded(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Parcours aléatoire d'une partie entière. Chaque donne est vérifiée : cartes
 * uniques, coups toujours possibles, décompte qui retombe sur 152, scores
 * cohérents avec les résultats de donne.
 */
function playRandomGame(seed: number): void {
  const rng = seeded(seed);
  const forcedJack = rng() < 0.5;
  const targetScore = rng() < 0.5 ? 301 : 1000;
  let step: GameStep = createGame({ targetScore, forcedJack }, (Math.floor(rng() * 4) % 4) as Seat, rng);
  let guard = 0;

  while (step.state.status === 'playing') {
    guard += 1;
    expect(guard).toBeLessThan(3000);
    const { deal } = step.state;

    if (deal.phase === 'over') {
      step = startNextDeal(step.state, rng);
      continue;
    }

    if (deal.phase === 'bidding') {
      const seat = deal.turn;
      // On prend une fois sur trois pour que des donnes blanches surviennent.
      if (rng() < 0.34) {
        const suit = deal.round === 1 ? undefined : pickSuit(deal.turnedCard, rng);
        step = applyAction(step.state, { type: 'take', seat, ...(suit ? { suit } : {}) });
      } else {
        step = applyAction(step.state, { type: 'pass', seat });
      }
      continue;
    }

    const seat = deal.turn;
    const options = playableCards(deal, seat);
    expect(options.length).toBeGreaterThan(0);
    for (const card of options) expect(deal.hands[seat]).toContain(card);

    const before = snapshot(step);
    step = applyAction(step.state, { type: 'play', seat, card: options[Math.floor(rng() * options.length)]! });
    expect(snapshot(step)).toEqual(before);

    if (step.state.deal.phase === 'over' && step.state.deal.result?.kind !== 'no-bid') {
      const { deal: done } = step.state;
      expect(done.tricks).toHaveLength(8);
      expect(done.points[0] + done.points[1]).toBe(TOTAL_CARD_POINTS);
      expect(sumTrickPoints(step)).toBe(TOTAL_CARD_POINTS);
    }
  }

  expect(step.state.winner).not.toBeNull();
  expect(step.state.scores[step.state.winner!]).toBeGreaterThanOrEqual(step.state.options.targetScore);
  const scored = step.state.history.reduce(
    (total, result) => total + result.scored[0] + result.scored[1],
    0,
  );
  expect(scored).toBe(step.state.scores[0] + step.state.scores[1]);
}

/** Les 32 cartes doivent toujours être présentes exactement une fois. */
function snapshot(step: GameStep): number {
  const { deal } = step.state;
  const seen = new Set<Card>();
  const add = (card: Card) => {
    expect(seen.has(card)).toBe(false);
    seen.add(card);
  };
  deal.hands.flat().forEach(add);
  deal.talon.forEach(add);
  if (!deal.turnedTaken) add(deal.turnedCard);
  deal.trick.forEach((played) => add(played.card));
  deal.tricks.forEach((trick) => trick.cards.forEach((played) => add(played.card)));
  expect(seen.size).toBe(32);
  return 32;
}

function sumTrickPoints(step: GameStep): number {
  const { deal } = step.state;
  const trump = deal.trump!;
  const perTeam: [number, number] = [0, 0];
  for (const trick of deal.tricks) {
    perTeam[teamOf(trick.winner)] += trick.cards.reduce(
      (total, played) => total + pointsOf(played.card, trump),
      0,
    );
  }
  expect(perTeam[0]).toBe(deal.points[0]);
  expect(perTeam[1]).toBe(deal.points[1]);
  return perTeam[0]! + perTeam[1]!;
}

function pickSuit(turnedCard: Card, rng: Rng) {
  const forbidden = turnedCard[turnedCard.length - 1];
  const suits = (['S', 'H', 'D', 'C'] as const).filter((suit) => suit !== forbidden);
  return suits[Math.floor(rng() * suits.length)]!;
}

describe('invariants sur des parties aléatoires', () => {
  it('joue 120 parties complètes sans violer un invariant', () => {
    for (let seed = 1; seed <= 120; seed += 1) {
      playRandomGame(seed);
    }
  }, 60_000);
});
