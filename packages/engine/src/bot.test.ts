import { describe, expect, it } from 'vitest';

import { chooseBid, chooseCard, handStrength, thinkingDelay } from './bot.js';
import { suitOf, type Card } from './cards.js';
import { applyAction, createGame, startNextDeal } from './game.js';
import { sampleHands } from './playout.js';
import { legalMoves, teamOf, type Seat } from './rules.js';
import type { GameState, GameStep, Rng } from './types.js';
import { viewFor } from './views.js';

/** Générateur déterministe (mulberry32) : les donnes sont reproductibles. */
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

const OPTIONS = { targetScore: 10_000_000, forcedJack: false };

/** Fait jouer la donne en cours par quatre robots, en vérifiant chaque coup. */
function playDeal(state: GameState, rng: Rng, check?: (state: GameState, card: Card) => void): GameState {
  let current = state;
  let guard = 0;
  while (current.deal.phase !== 'over') {
    guard += 1;
    expect(guard).toBeLessThan(200);
    const seat = current.deal.turn;
    const view = viewFor(current, seat);
    if (current.deal.phase === 'bidding') {
      const bid = chooseBid(view, rng);
      current = applyAction(
        current,
        bid.action === 'take'
          ? { type: 'take', seat, ...(bid.suit ? { suit: bid.suit } : {}) }
          : { type: 'pass', seat },
      ).state;
      continue;
    }
    const card = chooseCard(view, rng);
    check?.(current, card);
    current = applyAction(current, { type: 'play', seat, card }).state;
  }
  return current;
}

describe('enchères', () => {
  it('reconnaît une main qui porte le contrat', () => {
    // Valet, neuf et as d'atout, plus deux as : personne ne passe là-dessus.
    expect(handStrength(['JS', '9S', 'AS', '10S', 'AH', 'AD', '7C', '8C'], 'S')).toBeGreaterThan(80);
  });

  it('reconnaît une main sans rien', () => {
    expect(handStrength(['7S', '8S', '7H', '8H', '9H', '7D', '8D', '9D'], 'S')).toBeLessThan(30);
  });

  it('ne prend jamais la couleur de la retourne au second tour', () => {
    const rng = seeded(99);
    for (let trial = 0; trial < 300; trial += 1) {
      const { state } = createGame(OPTIONS, 3, rng);
      const second: GameState = { ...state, deal: { ...state.deal, round: 2 } };
      const bid = chooseBid(viewFor(second, second.deal.turn), rng);
      if (bid.action === 'take') {
        expect(bid.suit).toBeDefined();
        expect(bid.suit).not.toBe(suitOf(state.deal.turnedCard));
      }
    }
  });
});

describe('jeu de la carte', () => {
  it('ne joue jamais une carte interdite, sur des parties entières', () => {
    const rng = seeded(4242);
    let step: GameStep = createGame(OPTIONS, 1, rng);
    for (let deal = 0; deal < 8; deal += 1) {
      const done = playDeal(step.state, rng, (state, card) => {
        const legal = legalMoves(
          state.deal.hands[state.deal.turn],
          state.deal.trick,
          state.deal.trump!,
          state.deal.turn,
        );
        expect(legal).toContain(card);
      });
      expect(done.deal.phase).toBe('over');
      step = startNextDeal(done, rng);
    }
  });

  /**
   * Le seul test qui dise vraiment si le robot joue bien : sur un échantillon
   * de donnes, il doit tenir la grande majorité de ses contrats et n'annuler
   * qu'exceptionnellement la donne. Les bornes sont larges — c'est un garde-fou
   * contre une régression franche, pas un concours de précision.
   */
  it('tient ses contrats et laisse peu de donnes annulées', { timeout: 60_000 }, () => {
    const rng = seeded(20260814);
    let step: GameStep = createGame(OPTIONS, 0, rng);
    let taken = 0;
    let made = 0;
    let noBid = 0;
    const rounds = 90;

    for (let deal = 0; deal < rounds; deal += 1) {
      const done = playDeal(step.state, rng);
      const result = done.deal.result!;
      if (result.kind === 'no-bid') {
        noBid += 1;
      } else {
        taken += 1;
        if (result.kind === 'success' || result.kind === 'capot-takers') made += 1;
        // Le camp du preneur ne peut pas marquer moins que la défense sur un
        // contrat réussi : c'est la définition même du contrat.
        if (result.kind === 'success') {
          const takerTeam = teamOf(result.taker!);
          expect(result.raw[takerTeam]).toBeGreaterThan(result.raw[1 - takerTeam]!);
        }
      }
      step = startNextDeal(done, rng);
    }

    expect(noBid / rounds).toBeLessThan(0.15);
    expect(made / taken).toBeGreaterThan(0.65);
  });
});

describe('donnes imaginaires', () => {
  it('respecte le nombre de cartes et les couleurs manquantes', () => {
    const rng = seeded(2024);
    // Une vraie donne, prise et complétée : le talon est vide, et les cartes
    // que le robot ne voit pas sont exactement celles des trois autres mains.
    const start = createGame(OPTIONS, 3, seeded(8));
    const seat = start.state.deal.turn;
    const state: GameState = applyAction(start.state, { type: 'take', seat }).state;
    const view = viewFor(state, 0);

    const hands = sampleHands(
      {
        trump: state.deal.trump!,
        seen: new Set<Card>(view.hand),
        counts: view.deal.handCounts,
        // Le siège 2 s'est montré dépourvu de trèfle.
        voids: [new Set(), new Set(), new Set(['C']), new Set()],
        me: 0,
        hand: view.hand,
      },
      rng,
    );

    expect(hands).not.toBeNull();
    for (const seat of [0, 1, 2, 3] as Seat[]) {
      expect(hands![seat]).toHaveLength(view.deal.handCounts[seat]);
    }
    expect(hands![2].some((card) => suitOf(card) === 'C')).toBe(false);
    // Aucune carte inventée, aucune carte en double, et la main du robot est
    // rendue telle quelle.
    const all = [...hands![0], ...hands![1], ...hands![2], ...hands![3]];
    expect(new Set(all).size).toBe(all.length);
    expect(hands![0]).toEqual(view.hand);
  });
});

describe('rythme', () => {
  it('laisse le temps de lire, et va vite quand il n’y a rien à décider', () => {
    const rng = seeded(11);
    for (let trial = 0; trial < 50; trial += 1) {
      expect(thinkingDelay(rng, 'bid')).toBeGreaterThanOrEqual(1600);
      expect(thinkingDelay(rng, 'bid')).toBeLessThan(3000);
      expect(thinkingDelay(rng, 'play')).toBeGreaterThanOrEqual(1300);
      expect(thinkingDelay(rng, 'forced')).toBeLessThan(1200);
    }
  });
});
