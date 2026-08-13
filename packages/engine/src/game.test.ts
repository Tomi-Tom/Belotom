import { describe, expect, it } from 'vitest';

import { rankOf, suitOf, TOTAL_CARD_POINTS, type Card } from './cards.js';
import {
  applyAction,
  createGame,
  findGameWinner,
  IllegalActionError,
  playableCards,
  startNextDeal,
} from './game.js';
import { nextSeat, teamOf, type Seat } from './rules.js';
import type { DealResult, GameEvent, GameState, GameStep, Rng } from './types.js';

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

const OPTIONS = { targetScore: 1000, forcedJack: false };

function newGame(seed = 1, options = OPTIONS, dealer: Seat = 3): GameStep {
  return createGame(options, dealer, seeded(seed));
}

/** Premier siège à parler : le voisin du donneur. */
function firstSpeaker(dealer: Seat): Seat {
  return nextSeat(dealer);
}

function pass(step: GameStep): GameStep {
  return applyAction(step.state, { type: 'pass', seat: step.state.deal.turn });
}

function passRound(step: GameStep): GameStep {
  let current = step;
  for (let i = 0; i < 4; i += 1) current = pass(current);
  return current;
}

/** Joue la donne jusqu'au bout en choisissant toujours la première carte jouable. */
function playOutDeal(step: GameStep): { step: GameStep; events: GameEvent[] } {
  let current = step;
  const events: GameEvent[] = [...current.events];
  while (current.state.deal.phase === 'playing') {
    const seat = current.state.deal.turn;
    const card = playableCards(current.state.deal, seat)[0]!;
    current = applyAction(current.state, { type: 'play', seat, card });
    events.push(...current.events);
  }
  return { step: current, events };
}

describe('distribution', () => {
  it('donne cinq cartes à chacun, retourne une carte et garde onze cartes au talon', () => {
    const { state } = newGame();
    for (const seat of [0, 1, 2, 3] as Seat[]) {
      expect(state.deal.hands[seat]).toHaveLength(5);
    }
    expect(state.deal.talon).toHaveLength(11);
    expect(state.deal.turnedTaken).toBe(false);
    const all = new Set<Card>([
      ...state.deal.hands.flat(),
      ...state.deal.talon,
      state.deal.turnedCard,
    ]);
    expect(all.size).toBe(32);
  });

  it('fait parler en premier le voisin du donneur', () => {
    const { state } = newGame(1, OPTIONS, 3);
    expect(state.deal.turn).toBe(firstSpeaker(3));
    expect(state.deal.phase).toBe('bidding');
  });

  it('complète les mains à huit cartes et vide le talon après la prise', () => {
    const step = applyAction(newGame().state, { type: 'take', seat: firstSpeaker(3) });
    const { deal } = step.state;
    for (const seat of [0, 1, 2, 3] as Seat[]) {
      expect(deal.hands[seat]).toHaveLength(8);
    }
    expect(deal.talon).toHaveLength(0);
    expect(deal.hands[deal.taker!]).toContain(deal.turnedCard);
  });
});

describe('enchères', () => {
  it('fixe l’atout à la couleur de la retourne au premier tour', () => {
    const start = newGame();
    const step = applyAction(start.state, { type: 'take', seat: start.state.deal.turn });
    expect(step.state.deal.trump).toBe(suitOf(start.state.deal.turnedCard));
    expect(step.state.deal.phase).toBe('playing');
  });

  it('refuse de prendre à une autre couleur au premier tour', () => {
    const start = newGame();
    const otherSuit = (['S', 'H', 'D', 'C'] as const).find(
      (suit) => suit !== suitOf(start.state.deal.turnedCard),
    )!;
    expect(() => applyAction(start.state, { type: 'take', seat: start.state.deal.turn, suit: otherSuit }))
      .toThrow(IllegalActionError);
  });

  it('passe au second tour après quatre « passe » et redonne la parole au voisin du donneur', () => {
    const step = passRound(newGame(1, OPTIONS, 3));
    expect(step.state.deal.round).toBe(2);
    expect(step.state.deal.turn).toBe(firstSpeaker(3));
    expect(step.events.some((event) => event.type === 'bidding-round-2')).toBe(true);
  });

  it('interdit la couleur de la retourne au second tour', () => {
    const step = passRound(newGame());
    const turned = suitOf(step.state.deal.turnedCard);
    expect(() => applyAction(step.state, { type: 'take', seat: step.state.deal.turn, suit: turned }))
      .toThrow(/retourne/);
  });

  it('fait ramasser la retourne au preneur du second tour, même hors atout', () => {
    const step = passRound(newGame());
    const turned = step.state.deal.turnedCard;
    const suit = (['S', 'H', 'D', 'C'] as const).find((candidate) => candidate !== suitOf(turned))!;
    const taken = applyAction(step.state, { type: 'take', seat: step.state.deal.turn, suit });
    expect(taken.state.deal.trump).toBe(suit);
    expect(taken.state.deal.hands[taken.state.deal.taker!]).toContain(turned);
  });

  it('annule la donne quand tout le monde passe deux fois', () => {
    const step = passRound(passRound(newGame()));
    expect(step.state.deal.phase).toBe('over');
    expect(step.state.deal.result?.kind).toBe('no-bid');
    expect(step.state.scores).toEqual([0, 0]);
    expect(step.events.some((event) => event.type === 'no-bid')).toBe(true);
  });

  it('change de donneur à la donne suivante', () => {
    const step = passRound(passRound(newGame(1, OPTIONS, 3)));
    const next = startNextDeal(step.state, seeded(2));
    expect(next.state.deal.dealer).toBe(nextSeat(3));
    expect(next.state.dealNumber).toBe(2);
  });
});

describe('rotation de la donne', () => {
  it('fait tourner le donneur d’un siège à chaque donne, donne blanche comprise', () => {
    let step = newGame(1, OPTIONS, 3);
    const donneurs: Seat[] = [step.state.deal.dealer];

    for (let i = 0; i < 4; i += 1) {
      // Personne ne prend : la donne est annulée, mais la main passe quand même.
      step = passRound(passRound(step));
      expect(step.state.deal.result?.kind).toBe('no-bid');
      step = startNextDeal(step.state, seeded(10 + i));
      donneurs.push(step.state.deal.dealer);
    }

    expect(donneurs).toEqual([3, 0, 1, 2, 3]);
    // Et le premier à parler suit toujours le donneur.
    expect(step.state.deal.turn).toBe(nextSeat(step.state.deal.dealer));
  });

  it('distribue en partant du voisin du donneur, dans l’ordre des sièges', () => {
    const { state } = newGame(7, OPTIONS, 1);
    // Chacun reçoit cinq cartes, et la parole s'ouvre au voisin du donneur.
    for (const seat of [0, 1, 2, 3] as Seat[]) {
      expect(state.deal.hands[seat]).toHaveLength(5);
    }
    expect(state.deal.turn).toBe(2);
    expect(state.deal.trickLeader).toBe(2);
  });

  it('fait parler les quatre joueurs dans l’ordre au premier tour', () => {
    let step = newGame(3, OPTIONS, 0);
    const paroles: Seat[] = [];
    for (let i = 0; i < 4; i += 1) {
      paroles.push(step.state.deal.turn);
      step = pass(step);
    }
    expect(paroles).toEqual([1, 2, 3, 0]);
    // Le second tour repart du même joueur.
    expect(step.state.deal.round).toBe(2);
    expect(step.state.deal.turn).toBe(1);
  });
});

describe('les deux tours de prise', () => {
  it('n’accepte au premier tour que la couleur de la retourne', () => {
    const start = newGame(5);
    const turned = suitOf(start.state.deal.turnedCard);
    for (const suit of ['S', 'H', 'D', 'C'] as const) {
      if (suit === turned) continue;
      expect(() => applyAction(start.state, { type: 'take', seat: start.state.deal.turn, suit }))
        .toThrow(/couleur de la retourne/);
    }
    const taken = applyAction(start.state, { type: 'take', seat: start.state.deal.turn, suit: turned });
    expect(taken.state.deal.trump).toBe(turned);
  });

  it('accepte au second tour les trois autres couleurs, et refuse la retourne', () => {
    const second = passRound(newGame(5));
    const turned = suitOf(second.state.deal.turnedCard);
    expect(second.state.deal.round).toBe(2);

    for (const suit of ['S', 'H', 'D', 'C'] as const) {
      if (suit === turned) {
        expect(() => applyAction(second.state, { type: 'take', seat: second.state.deal.turn, suit }))
          .toThrow(/interdite au second tour/);
        continue;
      }
      const taken = applyAction(second.state, { type: 'take', seat: second.state.deal.turn, suit });
      expect(taken.state.deal.trump).toBe(suit);
      expect(taken.state.deal.phase).toBe('playing');
      // Le preneur ramasse la retourne même si elle n'est pas de l'atout.
      expect(taken.state.deal.hands[taken.state.deal.taker!]).toContain(second.state.deal.turnedCard);
    }
  });

  it('exige une couleur au second tour', () => {
    const second = passRound(newGame(5));
    expect(() => applyAction(second.state, { type: 'take', seat: second.state.deal.turn }))
      .toThrow(/choisir une couleur/);
  });
});

describe('entame', () => {
  it('fait entamer le voisin du donneur, et non le preneur', () => {
    // Le voisin du donneur passe, c'est le joueur suivant qui prend.
    const start = newGame(1, OPTIONS, 3);
    const afterPass = pass(start);
    const taker = afterPass.state.deal.turn;
    const step = applyAction(afterPass.state, { type: 'take', seat: taker });
    expect(step.state.deal.taker).toBe(taker);
    expect(step.state.deal.turn).toBe(firstSpeaker(3));
    expect(step.state.deal.turn).not.toBe(taker);
  });
});

describe('valet forcé', () => {
  /** Cherche une graine dont la retourne est un valet. */
  function seedWithTurnedJack(): number {
    for (let seed = 1; seed < 5000; seed += 1) {
      const step = createGame(OPTIONS, 3, seeded(seed));
      if (rankOf(step.state.deal.turnedCard) === 'J') return seed;
    }
    throw new Error('Aucune graine trouvée');
  }

  it('impose la prise au premier à parler quand l’option est active', () => {
    const seed = seedWithTurnedJack();
    const forced = createGame({ ...OPTIONS, forcedJack: true }, 3, seeded(seed));
    expect(forced.state.deal.taker).toBe(firstSpeaker(3));
    expect(forced.state.deal.forcedTake).toBe(true);
    expect(forced.state.deal.trump).toBe(suitOf(forced.state.deal.turnedCard));
    expect(forced.state.deal.phase).toBe('playing');
    expect(forced.events.some((event) => event.type === 'contract' && event.forced)).toBe(true);
  });

  it('ne change rien quand l’option est désactivée', () => {
    const seed = seedWithTurnedJack();
    const free = createGame(OPTIONS, 3, seeded(seed));
    expect(free.state.deal.phase).toBe('bidding');
    expect(free.state.deal.taker).toBeNull();
  });

  it('distribue correctement alors que preneur et entameur sont le même joueur', () => {
    const seed = seedWithTurnedJack();
    const forced = createGame({ ...OPTIONS, forcedJack: true }, 3, seeded(seed));
    const taker = forced.state.deal.taker!;
    expect(forced.state.deal.turn).toBe(taker);
    for (const seat of [0, 1, 2, 3] as Seat[]) {
      expect(forced.state.deal.hands[seat]).toHaveLength(8);
    }
    expect(forced.state.deal.talon).toHaveLength(0);
  });
});

describe('déroulement d’une donne complète', () => {
  it('joue huit plis et répartit exactement 152 points de cartes', () => {
    const start = applyAction(newGame().state, { type: 'take', seat: newGame().state.deal.turn });
    const { step } = playOutDeal(start);
    const { deal } = step.state;
    expect(deal.tricks).toHaveLength(8);
    expect(deal.points[0] + deal.points[1]).toBe(TOTAL_CARD_POINTS);
    expect(deal.hands.every((hand) => hand.length === 0)).toBe(true);
    expect(deal.result).not.toBeNull();
    expect(deal.lastTrick).not.toBeNull();
  });

  it('fait entamer le pli suivant par le vainqueur du pli', () => {
    const start = applyAction(newGame().state, { type: 'take', seat: newGame().state.deal.turn });
    const { step } = playOutDeal(start);
    for (let i = 1; i < step.state.deal.tricks.length; i += 1) {
      expect(step.state.deal.tricks[i]!.leader).toBe(step.state.deal.tricks[i - 1]!.winner);
    }
  });

  it('annonce belote puis rebelote quand un joueur détient roi et dame d’atout', () => {
    // On cherche une donne où la belote est effectivement distribuée.
    for (let seed = 1; seed < 200; seed += 1) {
      const start = createGame(OPTIONS, 3, seeded(seed));
      const taken = applyAction(start.state, { type: 'take', seat: start.state.deal.turn });
      if (taken.state.deal.beloteSeat === null) continue;
      const { step, events } = playOutDeal(taken);
      const announcements = events.filter((event) => event.type === 'belote');
      expect(announcements.map((event) => event.step)).toEqual(['belote', 'rebelote']);
      expect(step.state.deal.beloteProgress).toBe(2);
      expect(step.state.deal.result?.beloteTeam).toBe(teamOf(step.state.deal.beloteSeat!));
      return;
    }
    throw new Error('Aucune donne avec belote trouvée');
  });

  it('refuse une carte injouable et une action hors tour', () => {
    const start = applyAction(newGame().state, { type: 'take', seat: newGame().state.deal.turn });
    const seat = start.state.deal.turn;
    const otherSeat = nextSeat(seat);
    expect(() => applyAction(start.state, {
      type: 'play',
      seat: otherSeat,
      card: start.state.deal.hands[otherSeat][0]!,
    })).toThrow(/à vous de jouer/);
    expect(() => applyAction(start.state, { type: 'play', seat, card: 'AS' }))
      .toThrow();
  });
});

describe('enchaînement des donnes et fin de partie', () => {
  it('cumule les scores de donne en donne', () => {
    let step = newGame();
    let played = 0;
    for (let i = 0; i < 6 && step.state.status === 'playing'; i += 1) {
      if (step.state.deal.phase === 'bidding') {
        step = applyAction(step.state, { type: 'take', seat: step.state.deal.turn });
        step = playOutDeal(step).step;
        played += 1;
      }
      if (step.state.status === 'playing') step = startNextDeal(step.state, seeded(100 + i));
    }
    expect(played).toBeGreaterThan(0);
    expect(step.state.scores[0] + step.state.scores[1]).toBeGreaterThan(0);
    expect(step.state.history).toHaveLength(played);
  });
});

describe('findGameWinner', () => {
  const base: DealResult = {
    kind: 'success',
    dealer: 0,
    taker: 1,
    trump: 'S',
    raw: [0, 0],
    scored: [0, 0],
    litigeAdded: 0,
    litigeClaimed: 0,
    beloteTeam: null,
    tricksWon: [4, 4],
    totals: [0, 0],
  };

  it('déclare vainqueur la première équipe à atteindre la cible', () => {
    expect(findGameWinner([1010, 400], 1000, base)).toBe(0);
    expect(findGameWinner([900, 400], 1000, base)).toBeNull();
  });

  it('départage un double dépassement par le plus haut total', () => {
    expect(findGameWinner([1010, 1200], 1000, { ...base, tricksWon: [4, 4] })).toBe(1);
  });

  it('fait rejouer une donne en cas d’égalité parfaite au-delà de la cible', () => {
    expect(findGameWinner([1100, 1100], 1000, base)).toBeNull();
  });

  it('empêche une équipe capot de conclure sur ses seuls points de belote', () => {
    const capot: DealResult = { ...base, kind: 'capot-defense', tricksWon: [0, 8] };
    expect(findGameWinner([1000, 900], 1000, capot)).toBeNull();
    expect(findGameWinner([1000, 1200], 1000, capot)).toBe(1);
  });
});
