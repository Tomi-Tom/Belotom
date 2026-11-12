import { describe, expect, it } from 'vitest';

import { awkwardnessOf, chooseBid, chooseCard, handStrength, observedConstraints } from './bot.js';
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

describe('prises trop légères', () => {
  /** Une donne aux enchères, avec la main et la retourne imposées au siège qui parle. */
  function bidding(hand: Card[], turned: Card, round: 1 | 2, passes: number): GameState {
    const base = createGame(OPTIONS, 3, seeded(1)).state;
    const seat = base.deal.turn;
    const hands = [...base.deal.hands] as GameState['deal']['hands'];
    hands[seat] = hand;
    return { ...base, deal: { ...base.deal, hands, turnedCard: turned, round, passes } };
  }

  it('ne prend pas avec un seul atout qui n’est pas le valet', () => {
    // Retourne 8♠, au second tour : chaque autre couleur n'a qu'une carte,
    // et aucune n'est un valet. Même dernier à parler, même sans flottement.
    const state = bidding(['9C', 'AD', 'AH', 'AS', '10S'], '8S', 2, 3);
    for (const draw of [0, 0.5, 0.999]) {
      expect(chooseBid(viewFor(state, state.deal.turn), () => draw)).toEqual({ action: 'pass' });
    }
    // Au premier tour, la retourne seule ne fait pas un atout de plus.
    const first = bidding(['AH', 'AD', 'AC', '10H', '10D'], '8S', 1, 0);
    for (const draw of [0, 0.5, 0.999]) {
      expect(chooseBid(viewFor(first, first.deal.turn), () => draw)).toEqual({ action: 'pass' });
    }
  });

  it('peut encore prendre avec le valet seul, s’il a de quoi à côté', () => {
    const state = bidding(['AH', 'AD', 'AC', '10H', '10D'], 'JS', 1, 3);
    expect(chooseBid(viewFor(state, state.deal.turn), () => 0).action).toBe('take');
  });
});

describe('jeu de la carte', () => {
  it('ne joue jamais une carte interdite, sur des parties entières', { timeout: 30_000 }, () => {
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

describe('coups humains', () => {
  /** Une donne en jeu, mains et pli imposés (32 cartes, une fois chacune). */
  function playing(hands: Card[][], trick: { seat: Seat; card: Card }[], turn: Seat, trump: 'S' | 'H'): GameState {
    const base = createGame(OPTIONS, 3, seeded(1)).state;
    return {
      ...base,
      deal: {
        ...base.deal,
        hands: hands as GameState['deal']['hands'],
        talon: [],
        turnedCard: `7${trump}` as Card,
        turnedTaken: true,
        phase: 'playing',
        trump,
        taker: 1,
        trickLeader: trick[0]?.seat ?? turn,
        trick,
        turn,
      },
    };
  }

  it('n’entame pas un dix sec quand l’as de la couleur est dehors', () => {
    // Sud entame (atout cœur). Il a 10♣ sec ; l'as de trèfle est en face.
    const state = playing(
      [
        ['10C', '7D', '8D', '9D', 'KS', 'QS', '7S', '8S'],
        ['AC', 'KC', 'QC', 'JC', '9C', '8C', '7C', 'AD'],
        ['10D', 'JD', 'QD', 'KD', '9S', '10S', 'JS', 'AS'],
        ['7H', '8H', '9H', '10H', 'JH', 'QH', 'KH', 'AH'],
      ],
      [],
      0,
      'H',
    );
    const view = viewFor(state, 0);
    expect(awkwardnessOf(view, '10C')).toBeGreaterThan(0);
    expect(awkwardnessOf(view, '7D')).toBe(0);
    const rng = seeded(8);
    for (let trial = 0; trial < 10; trial += 1) {
      expect(chooseCard(view, rng)).not.toBe('10C');
    }
  });

  it('dernier sur un pli perdu, ne jette pas dix points de trop', () => {
    // Atout pique. Ouest entame A♥, Nord fournit 7♥, Est coupe 9♠ ;
    // Sud n'a plus de cœur ni d'atout : il garde son dix, il défausse le sept.
    const state = playing(
      [
        ['10D', '7D', '8C', '9C', '10C', 'JC', 'QC', '7C'],
        ['8H', '9H', '10H', 'JH', 'QH', 'KH', '7S'],
        ['8S', '10S', 'JS', 'QS', 'KS', 'AS', 'KC'],
        ['AD', 'KD', 'QD', 'JD', '9D', '8D', 'AC'],
      ],
      [
        { seat: 1, card: 'AH' },
        { seat: 2, card: '7H' },
        { seat: 3, card: '9S' },
      ],
      0,
      'S',
    );
    const view = viewFor(state, 0);
    expect(awkwardnessOf(view, '10D')).toBeGreaterThan(0);
    expect(awkwardnessOf(view, '7D')).toBe(0);
    const rng = seeded(9);
    for (let trial = 0; trial < 10; trial += 1) {
      expect(chooseCard(view, rng)).not.toBe('10D');
    }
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

describe('mémoire de la table', () => {
  /** Une donne prise au premier tour par le premier à parler. */
  function taken(seed: number): GameState {
    const start = createGame(OPTIONS, 3, seeded(seed));
    return applyAction(start.state, { type: 'take', seat: start.state.deal.turn }).state;
  }

  it('montre la retourne à tous pendant les enchères, puis qui l’a ramassée', () => {
    const start = createGame(OPTIONS, 3, seeded(5)).state;
    for (const seat of [0, 1, 2, 3] as Seat[]) {
      expect(viewFor(start, seat).deal.turnUp).toEqual({ card: start.deal.turnedCard, holder: null });
    }
    const state = taken(5);
    for (const seat of [0, 1, 2, 3] as Seat[]) {
      const view = viewFor(state, seat);
      // Elle a quitté le tapis, mais personne ne l'a oubliée.
      expect(view.deal.turnedCard).toBeNull();
      expect(view.deal.turnUp).toEqual({ card: state.deal.turnedCard, holder: state.deal.taker });
    }
  });

  it('place toujours la retourne chez le preneur tant qu’elle n’est pas tombée', () => {
    const rng = seeded(31);
    for (let seed = 1; seed <= 20; seed += 1) {
      const state = taken(seed);
      const taker = state.deal.taker!;
      const watcher = ((taker + 1) % 4) as Seat;
      const constraints = observedConstraints(viewFor(state, watcher));
      expect(constraints.placed).toContainEqual({ seat: taker, card: state.deal.turnedCard });
      for (let sample = 0; sample < 20; sample += 1) {
        const hands = sampleHands(constraints, rng)!;
        expect(hands[taker]).toContain(state.deal.turnedCard);
      }
    }
  });

  it('oublie la contrainte une fois la retourne jouée', () => {
    // On fait jouer la donne jusqu'à ce que la retourne tombe.
    const rng = seeded(77);
    let state = taken(3);
    const turned = state.deal.turnedCard;
    while (!state.deal.tricks.some((trick) => trick.cards.some((played) => played.card === turned)) &&
      !state.deal.trick.some((played) => played.card === turned)) {
      const seat = state.deal.turn;
      state = applyAction(state, { type: 'play', seat, card: chooseCard(viewFor(state, seat), rng) }).state;
    }
    if (state.deal.phase === 'over') return;
    const watcher = ((state.deal.taker! + 1) % 4) as Seat;
    expect(observedConstraints(viewFor(state, watcher)).placed).toEqual([]);
  });

  it('retient qui a annoncé « Belote » : l’autre figure est dans sa main', () => {
    const rng = seeded(404);
    let found = 0;
    for (let seed = 1; seed <= 400 && found < 5; seed += 1) {
      let state = taken(seed);
      if (state.deal.beloteSeat === null) continue;
      while (state.deal.phase === 'playing' && state.deal.beloteProgress === 0) {
        const seat = state.deal.turn;
        state = applyAction(state, { type: 'play', seat, card: chooseCard(viewFor(state, seat), rng) }).state;
      }
      if (state.deal.beloteProgress !== 1 || state.deal.phase !== 'playing') continue;
      found += 1;
      const holder = state.deal.beloteSeat!;
      const trump = state.deal.trump!;
      const shown = [...state.deal.tricks.flatMap((trick) => trick.cards), ...state.deal.trick].map(
        (played) => played.card,
      );
      const sister = ([`K${trump}`, `Q${trump}`] as Card[]).find((card) => !shown.includes(card))!;
      const watcher = ((holder + 1) % 4) as Seat;
      const constraints = observedConstraints(viewFor(state, watcher));
      expect(constraints.placed).toContainEqual({ seat: holder, card: sister });
      for (let sample = 0; sample < 30; sample += 1) {
        expect(sampleHands(constraints, rng)![holder]).toContain(sister);
      }
    }
    expect(found).toBeGreaterThan(0);
  });
});
