/**
 * Suite de conformité : transcription des cas de test numérotés de
 * `docs/RULES.md` §13, complétée par les cas limites identifiés à la lecture
 * de la spécification (§6.3, §9, §11, §12).
 *
 * Convention de notation : la spec écrit `♠ ♥ ♦ ♣` et `V D R A`, le moteur
 * écrit `S H D C` et `J Q K A`. La correspondance est donc :
 *   ♠ = S, ♥ = H, ♦ = D, ♣ = C   /   V = J, D = Q, R = K.
 *
 * Chaque test porte le numéro du cas de la spec (`T01`…`T64`) quand il en
 * transcrit un, ou la référence de la règle (`R0`…`R9`, `D01`…`D42`, `§x.y`)
 * quand il s'agit d'un cas limite ajouté.
 */

import { describe, expect, it } from 'vitest';

import { DECK, pointsOf, rankOf, suitOf, type Card, type Suit } from './cards.js';
import {
  applyAction,
  createGame,
  findGameWinner,
  IllegalActionError,
  playableCards,
  startNextDeal,
} from './game.js';
import {
  legalMoves,
  masterIndex,
  nextSeat,
  teamOf,
  trickPoints,
  trickWinner,
  type PlayedCard,
  type Seat,
} from './rules.js';
import { settleDeal, type DealTally } from './scoring.js';
import {
  DEFAULT_OPTIONS,
  type BySeat,
  type ByTeam,
  type DealResult,
  type DealState,
  type GameEvent,
  type GameOptions,
  type GameState,
  type GameStep,
  type Rng,
} from './types.js';

// ───────────────────────────── outillage ─────────────────────────────

/** `pli('0:AS', '1:7S')` : le siège 0 entame de l'as de pique. */
function pli(...entries: string[]): PlayedCard[] {
  return entries.map((entry) => {
    const [seat, card] = entry.split(':') as [string, Card];
    return { seat: Number(seat) as Seat, card };
  });
}

/** Comparaison ensembliste : l'ordre de `legalMoves` n'est pas normatif. */
function expectSameCards(actual: readonly Card[], expected: readonly Card[]): void {
  expect([...actual].sort()).toEqual([...expected].sort());
}

/** Générateur déterministe (mulberry32), même motif que `game.test.ts`. */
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

const OPTIONS: GameOptions = { targetScore: 1000, forcedJack: false };

function newGame(seed = 1, options: GameOptions = OPTIONS, dealer: Seat = 3): GameStep {
  return createGame(options, dealer, seeded(seed));
}

function pass(step: GameStep): GameStep {
  return applyAction(step.state, { type: 'pass', seat: step.state.deal.turn });
}

function passRound(step: GameStep): GameStep {
  let current = step;
  for (let i = 0; i < 4; i += 1) current = pass(current);
  return current;
}

/** Donne dont l'équipe 0 est preneuse ; `cardPoints` doit totaliser 152. */
function tally(overrides: Partial<DealTally> = {}): DealTally {
  return {
    takerTeam: 0,
    cardPoints: [82, 70],
    tricksWon: [4, 4],
    lastTrickWinner: 0,
    beloteTeam: null,
    litigePot: 0,
    ...overrides,
  };
}

/**
 * Fabrique un état de partie en phase de jeu à partir de quatre mains
 * imposées : indispensable pour éprouver capot, belote et fin de partie sur un
 * déroulé entièrement maîtrisé (aucun RNG).
 */
function craftGame(
  hands: BySeat<Card[]>,
  config: {
    trump: Suit;
    taker: Seat;
    dealer?: Seat;
    scores?: ByTeam<number>;
    litigePot?: number;
    options?: GameOptions;
  },
): GameState {
  const all = hands.flat();
  if (all.length !== 32 || new Set(all).size !== 32) {
    throw new Error('Répartition de test invalide : il faut les 32 cartes, une seule fois chacune');
  }
  for (const card of all) {
    if (!DECK.includes(card)) throw new Error(`Carte inconnue : ${card}`);
  }
  const dealer = config.dealer ?? 3;
  const leader = nextSeat(dealer);
  const beloteSeat =
    ([0, 1, 2, 3] as Seat[]).find(
      (seat) =>
        hands[seat].includes(`K${config.trump}` as Card) &&
        hands[seat].includes(`Q${config.trump}` as Card),
    ) ?? null;

  const deal: DealState = {
    dealer,
    hands: [[...hands[0]], [...hands[1]], [...hands[2]], [...hands[3]]],
    talon: [],
    turnedCard: hands[config.taker][0]!,
    turnedTaken: true,
    phase: 'playing',
    round: 1,
    turn: leader,
    passes: 0,
    trump: config.trump,
    taker: config.taker,
    forcedTake: false,
    trickLeader: leader,
    trick: [],
    tricks: [],
    lastTrick: null,
    beloteSeat,
    beloteProgress: 0,
    points: [0, 0],
    result: null,
  };

  return {
    options: config.options ?? OPTIONS,
    status: 'playing',
    scores: config.scores ?? [0, 0],
    litigePot: config.litigePot ?? 0,
    dealNumber: 1,
    deal,
    history: [],
    winner: null,
  };
}

/** Joue la séquence de cartes indiquée, dans l'ordre de parole. */
function playAll(state: GameState, cards: readonly Card[]): { step: GameStep; events: GameEvent[] } {
  let current: GameStep = { state, events: [] };
  const events: GameEvent[] = [];
  for (const card of cards) {
    const seat = current.state.deal.turn;
    current = applyAction(current.state, { type: 'play', seat, card });
    events.push(...current.events);
  }
  return { step: current, events };
}

/**
 * Répartition « capot » : l'équipe {P0,P2} remporte les 8 plis, P1 détient
 * roi + dame d'atout (belote dans le camp capoté). Atout ♠, entame P0.
 */
const CAPOT_HANDS: BySeat<Card[]> = [
  ['JS', '9S', 'AS', '10S', '8S', '7S', 'AH', 'AD'],
  ['KS', 'QS', '7H', '8H', '9H', 'JH', 'QH', 'KH'],
  ['10H', '7D', '8D', '9D', 'JD', 'QD', 'KD', '10D'],
  ['7C', '8C', '9C', 'JC', 'QC', 'KC', '10C', 'AC'],
];

/** Déroulé du capot ; `beloteFirst` choisit l'ordre roi/dame (D25). */
function capotSequence(beloteFirst: 'K' | 'Q' = 'K'): Card[] {
  const first: Card = beloteFirst === 'K' ? 'KS' : 'QS';
  const second: Card = beloteFirst === 'K' ? 'QS' : 'KS';
  return [
    'JS', first, '10H', '7C',
    '9S', second, '7D', '8C',
    'AS', '7H', '8D', '9C',
    '10S', '8H', '9D', 'JC',
    '8S', '9H', 'JD', 'QC',
    '7S', 'JH', 'QD', 'KC',
    'AH', 'QH', 'KD', '10C',
    'AD', 'KH', '10D', 'AC',
  ];
}

// ═════════════════ §13.1 — obligations de jeu : fournir ═════════════════

describe('§13.1 — obligation de fournir (R4)', () => {
  it('T01 — fournir la couleur demandée sans obligation de monter', () => {
    expectSameCards(legalMoves(['7H', '10H', 'JS', 'AC'], pli('0:KH'), 'S', 2), ['7H', '10H']);
  });

  it('T02 — fournir même quand couper serait plus fort', () => {
    const main: Card[] = ['AH', 'JS', '9S', 'AS', '10S', 'KS', 'QS', '8S'];
    expectSameCards(legalMoves(main, pli('0:KH'), 'S', 1), ['AH']);
  });

  it('T03 — aucune obligation de monter hors atout', () => {
    expectSameCards(legalMoves(['7H'], pli('0:KH', '1:AH'), 'S', 2), ['7H']);
  });
});

// ═════════════════ §13.2 — obligations de jeu : atout demandé ═════════════════

describe('§13.2 — atout demandé (R1/R2/R3)', () => {
  it('T04 — obligation de monter sur le plus fort atout du tapis', () => {
    expectSameCards(legalMoves(['QS', 'AS', 'KH'], pli('0:8S'), 'S', 2), ['QS', 'AS']);
  });

  it('T05 — tous mes atouts quand je ne peux pas monter', () => {
    expectSameCards(legalMoves(['QS', '7S', 'AC'], pli('0:8S', '1:KS'), 'S', 2), ['QS', '7S']);
  });

  it('T06 — aucun atout ne bat le valet : tous mes atouts', () => {
    expectSameCards(legalMoves(['9S', 'AS', '10H'], pli('0:JS'), 'S', 1), ['9S', 'AS']);
  });

  it('T07 — on monte y compris sur son partenaire (D17)', () => {
    expectSameCards(legalMoves(['9S', 'JS', '7H'], pli('0:AS'), 'S', 2), ['9S', 'JS']);
  });

  it('T08 — défausse libre quand on n’a aucun atout alors que l’atout est demandé', () => {
    const main: Card[] = ['AH', '10D', '7C'];
    expectSameCards(legalMoves(main, pli('0:8S'), 'S', 1), main);
  });

  it('T09 — un seul atout, inférieur : il est jouable malgré tout', () => {
    expectSameCards(legalMoves(['9S', 'KH'], pli('0:7S', '1:QS', '2:JS'), 'S', 3), ['9S']);
  });

  it('§6.5.1 — partenaire maître à l’atout : l’obligation de monter prime quand même', () => {
    // P0 (partenaire de P2) est maître avec la dame ; P2 doit néanmoins monter.
    expectSameCards(legalMoves(['KS', '7S', 'AH'], pli('0:QS', '1:8S'), 'S', 2), ['KS']);
  });
});

// ═════════════════ §13.3 — couper / partenaire maître ═════════════════

describe('§13.3 — couper, surcouper, sous-couper, partenaire maître', () => {
  it('T10 — obligation de couper quand le partenaire n’a pas encore joué (R7)', () => {
    expectSameCards(legalMoves(['7S', 'AS', '10D'], pli('0:KH'), 'S', 1), ['7S', 'AS']);
  });

  it('T11 — partenaire maître : liberté totale, petit atout compris (R5/D19)', () => {
    const main: Card[] = ['JS', '7S', '8D'];
    expectSameCards(legalMoves(main, pli('0:KH', '1:7H'), 'S', 2), main);
  });

  it('T12 — surcoupe obligatoire (R8)', () => {
    expectSameCards(legalMoves(['JS', '9S', 'AD'], pli('0:KH', '1:8S'), 'S', 2), ['JS', '9S']);
  });

  it('T13 — sous-coupe obligatoire quand la surcoupe est impossible (R9/D21)', () => {
    expectSameCards(legalMoves(['7S', '8S', 'AD', 'KC'], pli('0:KH', '1:10S'), 'S', 2), ['7S', '8S']);
  });

  it.skip('T14 — option allowDiscardInsteadOfUndertrump : NON IMPLÉMENTÉE (legalMoves n’a pas de paramètre d’options)', () => {
    // La spec §12.3 prévoit `legalMoves(hand, trick, T, me, opts)` ; le moteur
    // expose `legalMoves(hand, trick, trump, seat)` sans options. Le défaut FFB
    // (sous-coupe obligatoire) est bien celui retenu, cf. T13.
  });

  it('T15 — partenaire surcoupé : il n’est plus maître, sous-coupe obligatoire', () => {
    expectSameCards(legalMoves(['9S', 'AD'], pli('0:KH', '1:8S', '2:JS'), 'S', 3), ['9S']);
  });

  it('T16 — partenaire sous-coupé par l’adversaire : il reste maître, liberté totale (§6.5.4)', () => {
    const main: Card[] = ['JS', 'AD', '10C'];
    expectSameCards(legalMoves(main, pli('0:KH', '1:8S', '2:7S'), 'S', 3), main);
  });

  it('T17 — chicane totale sans atout : défausse libre (R6)', () => {
    const main: Card[] = ['AD', '7D', 'QC'];
    expectSameCards(legalMoves(main, pli('0:KH'), 'S', 1), main);
  });

  it('T18 — main entièrement atout, adversaire maître : coupe obligatoire, choix libre (R7)', () => {
    const main: Card[] = ['7S', '8S', 'JS'];
    expectSameCards(legalMoves(main, pli('0:KH', '1:AH'), 'S', 2), main);
  });

  it('T19 — main entièrement atout, partenaire maître : le petit atout est permis (D22)', () => {
    const main: Card[] = ['7S', 'JS'];
    expectSameCards(legalMoves(main, pli('0:KH', '1:7H'), 'S', 2), main);
  });

  it('T20 — liberté totale à l’entame (R0)', () => {
    const main: Card[] = ['JS', '7H', 'AD'];
    expectSameCards(legalMoves(main, [], 'S', 0), main);
  });

  it('R9 — sous-coupe avec un unique atout inférieur : il est imposé', () => {
    expectSameCards(legalMoves(['7S', 'AD'], pli('0:KH', '1:AS'), 'S', 2), ['7S']);
  });

  it('R5 — chicane, partenaire maître et aucun atout : liberté totale', () => {
    const main: Card[] = ['AD', '7C'];
    expectSameCards(legalMoves(main, pli('0:KH', '1:7H'), 'S', 2), main);
  });

  it('R7 — chicane totale : le partenaire ayant déjà défaussé n’est pas maître', () => {
    // P1 a défaussé du carreau : le maître reste P0, adversaire de P3.
    expectSameCards(legalMoves(['8S', 'AC'], pli('0:KH', '1:AD', '2:7H'), 'S', 3), ['8S']);
  });

  it('§15.2 — legalMoves n’est jamais vide et reste inclus dans la main', () => {
    const rng = seeded(42);
    for (let essai = 0; essai < 400; essai += 1) {
      const melange = [...DECK].sort(() => rng() - 0.5);
      const main = melange.slice(0, 1 + Math.floor(rng() * 8));
      const reste = melange.slice(8);
      const tailleTrick = Math.floor(rng() * 4);
      const trick: PlayedCard[] = reste
        .slice(0, tailleTrick)
        .map((card, index) => ({ seat: index as Seat, card }));
      const coups = legalMoves(main, trick, 'S', 3);
      expect(coups.length).toBeGreaterThan(0);
      expect(coups.every((card) => main.includes(card))).toBe(true);
    }
  });
});

// ═════════════════ §13.4 — trickWinner ═════════════════

describe('§13.4 — résolution du pli', () => {
  it('T21 — la plus forte carte de la couleur demandée', () => {
    expect(trickWinner(pli('0:KH', '1:7H', '2:AH', '3:10H'), 'S')).toBe(2);
  });

  it('T22 — le plus petit atout bat la plus forte carte ordinaire', () => {
    expect(trickWinner(pli('0:AH', '1:KH', '2:7S', '3:10H'), 'S')).toBe(2);
  });

  it('T23 — ordre de l’atout V > 9 > A > 10', () => {
    expect(trickWinner(pli('0:AS', '1:10S', '2:9S', '3:JS'), 'S')).toBe(3);
  });

  it('T24 — une défausse ne peut jamais remporter le pli', () => {
    expect(trickWinner(pli('0:7H', '1:AD', '2:AC', '3:8H'), 'S')).toBe(3);
  });

  it('T25 — la plus forte coupe l’emporte', () => {
    expect(trickWinner(pli('0:KH', '1:8S', '2:JS', '3:9S'), 'S')).toBe(2);
  });

  it('T26 — trickWinner fonctionne sur un pli partiel', () => {
    expect(trickWinner(pli('0:KH', '1:7S'), 'S')).toBe(1);
    expect(masterIndex(pli('0:KH'), 'S')).toBe(0);
    expect(masterIndex([], 'S')).toBe(-1);
  });

  it('§5.3 — 62 points à l’atout, 30 par couleur ordinaire, 152 au total', () => {
    for (const trump of ['S', 'H', 'D', 'C'] as Suit[]) {
      const total = DECK.reduce((somme, card) => somme + pointsOf(card, trump), 0);
      expect(total).toBe(152);
      const atout = DECK.filter((card) => suitOf(card) === trump).reduce(
        (somme, card) => somme + pointsOf(card, trump),
        0,
      );
      expect(atout).toBe(62);
    }
    expect(trickPoints(pli('0:JS', '1:9S', '2:AH', '3:10H'), 'S')).toBe(55);
  });
});

// ═════════════════ §13.5 — décompte de donne ═════════════════

describe('§13.5 — décompte de fin de donne', () => {
  it('T27 — somme de contrôle : 162 points par donne, 252 en cas de capot', () => {
    const ordinaire = settleDeal(tally({ cardPoints: [72, 80] }));
    expect(ordinaire.raw[0] + ordinaire.raw[1]).toBe(162);
    const capot = settleDeal(tally({ cardPoints: [152, 0], tricksWon: [8, 0] }));
    expect(capot.raw[0] + capot.raw[1]).toBe(252);
  });

  it('T28 — contrat réussi 82 contre 80 : chacun marque son total', () => {
    const resultat = settleDeal(tally({ cardPoints: [72, 80] }));
    expect(resultat.kind).toBe('success');
    expect(resultat.scored).toEqual<ByTeam<number>>([82, 80]);
  });

  it('T29 — litige 81-81 : la défense encaisse, le preneur alimente la cagnotte', () => {
    const resultat = settleDeal(tally({ cardPoints: [71, 81] }));
    expect(resultat.kind).toBe('tie');
    expect(resultat.raw).toEqual<ByTeam<number>>([81, 81]);
    expect(resultat.scored).toEqual<ByTeam<number>>([0, 81]);
    expect(resultat.litigeAdded).toBe(81);
  });

  it('T30 — la cagnotte va aux preneurs qui réussissent la donne suivante', () => {
    const resultat = settleDeal(tally({ cardPoints: [85, 67], litigePot: 81 }));
    expect(resultat.kind).toBe('success');
    expect(resultat.scored).toEqual<ByTeam<number>>([176, 67]);
    expect(resultat.litigeClaimed).toBe(81);
    expect(resultat.litigeAdded).toBe(0);
  });

  it('T31 — la cagnotte va à la défense quand la donne suivante chute', () => {
    const resultat = settleDeal(tally({ cardPoints: [60, 92], lastTrickWinner: 1, litigePot: 81 }));
    expect(resultat.kind).toBe('fail');
    expect(resultat.scored).toEqual<ByTeam<number>>([0, 243]);
  });

  it.skip('T32 — option litige = "off" : NON IMPLÉMENTÉE (settleDeal ne connaît que le litige actif)', () => {
    // §14 prévoit `litige: 'on' | 'off'` ; `GameOptions` n'expose pas ce réglage,
    // le moteur applique toujours la règle FFB du litige (défaut 'on').
  });

  it('T33 — chute simple : 0 pour les preneurs, 162 pour la défense', () => {
    const resultat = settleDeal(tally({ cardPoints: [69, 83] }));
    expect(resultat.kind).toBe('fail');
    expect(resultat.scored).toEqual<ByTeam<number>>([0, 162]);
  });

  it('T34 — chute : la belote des preneurs est imprenable', () => {
    const resultat = settleDeal(
      tally({ cardPoints: [59, 93], lastTrickWinner: 1, beloteTeam: 0 }),
    );
    expect(resultat.kind).toBe('fail');
    expect(resultat.scored).toEqual<ByTeam<number>>([20, 162]);
  });

  it('T35 — chute avec belote côté défense : 162 + 20', () => {
    const resultat = settleDeal(tally({ cardPoints: [60, 92], beloteTeam: 1 }));
    expect(resultat.kind).toBe('fail');
    expect(resultat.scored).toEqual<ByTeam<number>>([0, 182]);
  });

  it('T36 — le seuil de 82 est invalidé par la belote (D31)', () => {
    const resultat = settleDeal(tally({ cardPoints: [62, 90], beloteTeam: 0 }));
    expect(resultat.kind).toBe('success');
    expect(resultat.scored).toEqual<ByTeam<number>>([92, 90]);
  });

  it('T37 — capot des preneurs : 252 contre 0', () => {
    const resultat = settleDeal(tally({ cardPoints: [152, 0], tricksWon: [8, 0] }));
    expect(resultat.kind).toBe('capot-takers');
    expect(resultat.scored).toEqual<ByTeam<number>>([252, 0]);
  });

  it('T38 — capot des preneurs, belote chez la défense : 252 contre 20', () => {
    const resultat = settleDeal(
      tally({ cardPoints: [152, 0], tricksWon: [8, 0], beloteTeam: 1 }),
    );
    expect(resultat.kind).toBe('capot-takers');
    expect(resultat.scored).toEqual<ByTeam<number>>([252, 20]);
  });

  it('T39 — capot de la défense : 252 pour elle, 0 pour les preneurs', () => {
    const resultat = settleDeal(
      tally({ cardPoints: [0, 152], tricksWon: [0, 8], lastTrickWinner: 1 }),
    );
    expect(resultat.kind).toBe('capot-defense');
    expect(resultat.scored).toEqual<ByTeam<number>>([0, 252]);
  });

  it('T40 — capot de la défense, belote chez les preneurs : 20 contre 252', () => {
    const resultat = settleDeal(
      tally({ cardPoints: [0, 152], tricksWon: [0, 8], lastTrickWinner: 1, beloteTeam: 0 }),
    );
    expect(resultat.kind).toBe('capot-defense');
    expect(resultat.scored).toEqual<ByTeam<number>>([20, 252]);
  });

  it('T41 — 162 à 0 sans capot : la défense a fait un pli blanc', () => {
    const resultat = settleDeal(tally({ cardPoints: [152, 0], tricksWon: [7, 1] }));
    expect(resultat.kind).toBe('success');
    expect(resultat.scored).toEqual<ByTeam<number>>([162, 0]);
  });

  it('§9.3 — l’équipe capot ajoute sa belote aux 252 points', () => {
    // Arbitrage retenu (cf. docs/DECISIONS.md) : la belote est imprenable et
    // s'ajoute toujours à la marque de son détenteur, capot compris. La spec
    // ne l'ajoutait pas explicitement au forfait de 252 ; on aligne sur la
    // pratique courante et sur le traitement symétrique de l'équipe capotée,
    // qui conserve elle aussi ses 20 points.
    const resultat = settleDeal(
      tally({ cardPoints: [152, 0], tricksWon: [8, 0], beloteTeam: 0 }),
    );
    expect(resultat.kind).toBe('capot-takers');
    expect(resultat.scored).toEqual<ByTeam<number>>([272, 0]);
  });

  it('§9.4 — litiges successifs : la cagnotte s’accumule', () => {
    const premier = settleDeal(tally({ cardPoints: [71, 81] }));
    expect(premier.litigeAdded).toBe(81);
    const second = settleDeal(tally({ cardPoints: [71, 81], litigePot: premier.litigeAdded }));
    expect(second.kind).toBe('tie');
    expect(second.litigeClaimed).toBe(0);
    // `game.ts` compose : pot = pot - claimed + added → 81 - 0 + 81 = 162.
    const potCumule = premier.litigeAdded - second.litigeClaimed + second.litigeAdded;
    expect(potCumule).toBe(162);
    const troisieme = settleDeal(tally({ cardPoints: [85, 67], litigePot: potCumule }));
    expect(troisieme.scored).toEqual<ByTeam<number>>([95 + 162, 67]);
  });

  it('§9.4 — en litige, la belote du preneur est marquée tout de suite et sort de la cagnotte', () => {
    const resultat = settleDeal(tally({ cardPoints: [61, 91], beloteTeam: 0 }));
    expect(resultat.kind).toBe('tie');
    expect(resultat.raw).toEqual<ByTeam<number>>([91, 91]);
    expect(resultat.scored).toEqual<ByTeam<number>>([20, 91]);
    expect(resultat.litigeAdded).toBe(71);
  });

  it('§9.5 — capot des preneurs avec cagnotte en attente : ils l’encaissent', () => {
    const resultat = settleDeal(
      tally({ cardPoints: [152, 0], tricksWon: [8, 0], litigePot: 81 }),
    );
    expect(resultat.scored).toEqual<ByTeam<number>>([333, 0]);
  });

  it('§9.1 — le décompte refuse un total de cartes différent de 152', () => {
    expect(() => settleDeal(tally({ cardPoints: [80, 80] }))).toThrow();
  });
});

// ═════════════════ §13.6 — annonces (non implémentées, D26) ═════════════════

describe('§13.6 — annonces : hors périmètre du moteur (D26)', () => {
  it('D26 — le moteur n’expose aucune option d’annonces : elles sont désactivées par construction', () => {
    expect(Object.keys(DEFAULT_OPTIONS).sort()).toEqual(['forcedJack', 'targetScore']);
    expect(DEFAULT_OPTIONS.forcedJack).toBe(false);
    expect(DEFAULT_OPTIONS.targetScore).toBe(1000);
    // `DealTally` ne comporte aucun champ d'annonces : T42 à T53 sont sans objet.
    expect(Object.keys(tally()).sort()).toEqual(
      ['beloteTeam', 'cardPoints', 'lastTrickWinner', 'litigePot', 'takerTeam', 'tricksWon'].sort(),
    );
  });

  it.skip('T42 à T53 — tierce / cinquante / cent / carré : NON IMPLÉMENTÉS (belote classique sans annonces)', () => {
    // D26 : « La belote classique se joue sans annonces », `declarations: false`
    // par défaut. Le moteur ne modélise pas du tout les annonces : aucun de ces
    // cas n'est exploitable en l'état.
  });
});

// ═════════════════ §13.7 — enchères, distribution, fin de partie ═════════════════

describe('§13.7 — enchères et distribution', () => {
  it('T54 — prise au premier tour : atout = couleur de la retourne, mains complétées à 8', () => {
    const start = newGame(1, OPTIONS, 3);
    const retourne = start.state.deal.turnedCard;
    const step = applyAction(start.state, { type: 'take', seat: start.state.deal.turn });
    const { deal } = step.state;
    expect(deal.trump).toBe(suitOf(retourne));
    expect(deal.round).toBe(1);
    for (const seat of [0, 1, 2, 3] as Seat[]) expect(deal.hands[seat]).toHaveLength(8);
    expect(deal.talon).toHaveLength(0);
    expect(deal.hands[deal.taker!]).toContain(retourne);
  });

  it('T55 — prise au second tour : le preneur ramasse quand même la retourne (D11)', () => {
    const start = passRound(newGame(1, OPTIONS, 3));
    const retourne = start.state.deal.turnedCard;
    const autreCouleur = (['S', 'H', 'D', 'C'] as Suit[]).find((suit) => suit !== suitOf(retourne))!;
    const step = applyAction(start.state, {
      type: 'take',
      seat: start.state.deal.turn,
      suit: autreCouleur,
    });
    const { deal } = step.state;
    expect(deal.round).toBe(2);
    expect(deal.trump).toBe(autreCouleur);
    expect(deal.trump).not.toBe(suitOf(retourne));
    expect(deal.hands[deal.taker!]).toContain(retourne);
    for (const seat of [0, 1, 2, 3] as Seat[]) expect(deal.hands[seat]).toHaveLength(8);
    expect(deal.talon).toHaveLength(0);
  });

  it('T56 — la couleur de la retourne est interdite au second tour (D10)', () => {
    const start = passRound(newGame(1, OPTIONS, 3));
    const retourne = suitOf(start.state.deal.turnedCard);
    expect(() =>
      applyAction(start.state, { type: 'take', seat: start.state.deal.turn, suit: retourne }),
    ).toThrow(IllegalActionError);
  });

  it('T57 — quatre « passe » deux fois : donne annulée, le donneur passe à P0 (D12)', () => {
    const step = passRound(passRound(newGame(1, OPTIONS, 3)));
    expect(step.state.deal.phase).toBe('over');
    expect(step.state.deal.result?.kind).toBe('no-bid');
    expect(step.state.scores).toEqual<ByTeam<number>>([0, 0]);
    const suivant = startNextDeal(step.state, seeded(7));
    expect(suivant.state.deal.dealer).toBe(0);
  });

  it('T58 — c’est P0 qui entame, jamais le preneur (D8)', () => {
    let step = newGame(1, OPTIONS, 3);
    step = pass(step); // P0 passe
    step = pass(step); // P1 passe
    const preneur = step.state.deal.turn; // P2
    expect(preneur).toBe(2);
    step = applyAction(step.state, { type: 'take', seat: preneur });
    expect(step.state.deal.taker).toBe(2);
    expect(step.state.deal.trickLeader).toBe(0);
    expect(step.state.deal.turn).toBe(0);
  });

  it('§4.5 — invariants des enchères sur plusieurs graines', () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const start = newGame(seed, OPTIONS, 3);
      const retourne = start.state.deal.turnedCard;
      const r1 = applyAction(start.state, { type: 'take', seat: start.state.deal.turn });
      expect(r1.state.deal.trump).toBe(suitOf(retourne));
      expect(r1.state.deal.hands[r1.state.deal.taker!]).toContain(retourne);

      const apresPasses = passRound(newGame(seed, OPTIONS, 3));
      const autre = (['S', 'H', 'D', 'C'] as Suit[]).find((suit) => suit !== suitOf(retourne))!;
      const r2 = applyAction(apresPasses.state, {
        type: 'take',
        seat: apresPasses.state.deal.turn,
        suit: autre,
      });
      expect(r2.state.deal.trump).not.toBe(suitOf(retourne));
      expect(r2.state.deal.hands[r2.state.deal.taker!]).toContain(retourne);
    }
  });

  it('D4 — le donneur passe au joueur suivant (nextSeat) à chaque donne', () => {
    let step = passRound(passRound(newGame(1, OPTIONS, 3)));
    const donneurs: Seat[] = [step.state.deal.dealer];
    for (let i = 0; i < 3; i += 1) {
      step = passRound(passRound(startNextDeal(step.state, seeded(50 + i))));
      donneurs.push(step.state.deal.dealer);
    }
    expect(donneurs).toEqual<Seat[]>([3, 0, 1, 2]);
  });

  it('§9.4 — une donne blanche laisse la cagnotte de litige intacte', () => {
    const start = newGame(1, OPTIONS, 3);
    const avecCagnotte: GameState = { ...start.state, litigePot: 81 };
    const step = passRound(passRound({ state: avecCagnotte, events: [] }));
    expect(step.state.deal.result?.kind).toBe('no-bid');
    expect(step.state.litigePot).toBe(81);
    expect(step.state.scores).toEqual<ByTeam<number>>([0, 0]);
  });
});

// ═════════════════ §11 — variante « valet forcé » ═════════════════

describe('§11 — valet forcé (D40)', () => {
  /** Première graine dont la retourne est un valet. */
  function graineValet(dealer: Seat = 3): number {
    for (let seed = 1; seed < 5000; seed += 1) {
      const step = createGame(OPTIONS, dealer, seeded(seed));
      if (rankOf(step.state.deal.turnedCard) === 'J') return seed;
    }
    throw new Error('Aucune graine trouvée');
  }

  it('T59 — P0 prend d’office à la couleur du valet, sans parole ni second tour', () => {
    const seed = graineValet();
    const step = createGame({ ...OPTIONS, forcedJack: true }, 3, seeded(seed));
    const { deal } = step.state;
    expect(deal.taker).toBe(0);
    expect(deal.forcedTake).toBe(true);
    expect(deal.trump).toBe(suitOf(deal.turnedCard));
    expect(deal.phase).toBe('playing');
    expect(deal.round).toBe(1);
    expect(deal.hands[0]).toContain(deal.turnedCard);
    expect(deal.hands[0]).toHaveLength(8);
    expect(deal.talon).toHaveLength(0);
    // Aucune parole n'est possible : les enchères sont déjà closes.
    expect(() => applyAction(step.state, { type: 'pass', seat: 0 })).toThrow(IllegalActionError);
    expect(step.events.some((event) => event.type === 'contract' && event.forced)).toBe(true);
  });

  it('T60 — sans l’option, la retourne valet n’impose rien', () => {
    const seed = graineValet();
    const step = createGame(OPTIONS, 3, seeded(seed));
    expect(step.state.deal.phase).toBe('bidding');
    expect(step.state.deal.taker).toBeNull();
    const apres = pass(step);
    expect(apres.state.deal.turn).toBe(1);
  });

  it('§11.3.1 — preneur et entameur confondus : la distribution reste correcte', () => {
    const seed = graineValet();
    const step = createGame({ ...OPTIONS, forcedJack: true }, 3, seeded(seed));
    const { deal } = step.state;
    expect(deal.taker).toBe(deal.trickLeader);
    expect(deal.turn).toBe(deal.taker);
    for (const seat of [0, 1, 2, 3] as Seat[]) expect(deal.hands[seat]).toHaveLength(8);
    const toutes = new Set<Card>(deal.hands.flat());
    expect(toutes.size).toBe(32);
    expect(playableCards(deal, 0)).toHaveLength(8);
  });

  it('§11.2 — le valet forcé s’applique quel que soit le donneur : c’est toujours son voisin', () => {
    for (const dealer of [0, 1, 2, 3] as Seat[]) {
      const seed = graineValet(dealer);
      const step = createGame({ ...OPTIONS, forcedJack: true }, dealer, seeded(seed));
      expect(step.state.deal.taker).toBe(nextSeat(dealer));
      expect(step.state.deal.taker).not.toBe(dealer);
    }
  });
});

// ═════════════════ Donne complète maîtrisée : capot et belote ═════════════════

describe('donne complète imposée — capot, belote, obligations en situation', () => {
  it('T38 (bout en bout) — capot des preneurs, belote dans le camp capoté', () => {
    const state = craftGame(CAPOT_HANDS, { trump: 'S', taker: 0, dealer: 3 });
    expect(state.deal.beloteSeat).toBe(1);
    const { step } = playAll(state, capotSequence());
    const resultat = step.state.deal.result!;
    expect(resultat.kind).toBe('capot-takers');
    expect(resultat.tricksWon).toEqual<ByTeam<number>>([8, 0]);
    expect(step.state.deal.points).toEqual<ByTeam<number>>([152, 0]);
    expect(resultat.scored).toEqual<ByTeam<number>>([252, 20]);
    expect(resultat.beloteTeam).toBe(1);
  });

  it('T40 (bout en bout) — même donne prise par la défense : capot de la défense', () => {
    const state = craftGame(CAPOT_HANDS, { trump: 'S', taker: 1, dealer: 3 });
    const { step } = playAll(state, capotSequence());
    const resultat = step.state.deal.result!;
    expect(resultat.kind).toBe('capot-defense');
    // Le preneur capoté conserve sa belote (20), la défense marque 252.
    expect(resultat.scored).toEqual<ByTeam<number>>([252, 20]);
  });

  it('D23/D25 — belote puis rebelote, dans l’ordre roi-dame comme dame-roi', () => {
    for (const ordre of ['K', 'Q'] as const) {
      const state = craftGame(CAPOT_HANDS, { trump: 'S', taker: 0, dealer: 3 });
      const { step, events } = playAll(state, capotSequence(ordre));
      const annonces = events.filter((event) => event.type === 'belote');
      expect(annonces.map((event) => (event as { step: string }).step)).toEqual([
        'belote',
        'rebelote',
      ]);
      expect(step.state.deal.beloteProgress).toBe(2);
      expect(step.state.deal.result?.beloteTeam).toBe(1);
    }
  });

  it('R2/R3/R5/R6 en situation de jeu réelle', () => {
    const state = craftGame(CAPOT_HANDS, { trump: 'S', taker: 0, dealer: 3 });
    // Pli 1 : P0 entame du valet d'atout.
    let step: GameStep = applyAction(state, { type: 'play', seat: 0, card: 'JS' });
    // R2 : P1 a roi et dame d'atout, aucun ne bat le valet → les deux sont jouables.
    expectSameCards(playableCards(step.state.deal, 1), ['KS', 'QS']);
    step = applyAction(step.state, { type: 'play', seat: 1, card: 'KS' });
    // R3 : P2 n'a aucun atout alors que l'atout est demandé → défausse libre.
    expect(playableCards(step.state.deal, 2)).toHaveLength(8);
    step = applyAction(step.state, { type: 'play', seat: 2, card: '10H' });
    // R6 : P3, chicane et sans atout, est libre lui aussi.
    expect(playableCards(step.state.deal, 3)).toHaveLength(8);
    step = applyAction(step.state, { type: 'play', seat: 3, card: '7C' });
    expect(step.state.deal.tricks[0]!.winner).toBe(0);

    // Pli 7 : P0 entame de l'as de cœur, P1 doit fournir.
    const suite = capotSequence().slice(4, 24);
    step = playAll(step.state, suite).step;
    step = applyAction(step.state, { type: 'play', seat: 0, card: 'AH' });
    expectSameCards(playableCards(step.state.deal, 1), ['QH', 'KH']);
    step = applyAction(step.state, { type: 'play', seat: 1, card: 'QH' });
    // R5 : P2 est chicane à cœur mais son partenaire P0 est maître → liberté totale.
    expectSameCards(playableCards(step.state.deal, 2), ['KD', '10D']);
  });

  it('§9.5 — un capot ne peut pas comporter de belote dans les deux camps', () => {
    // Un seul roi et une seule dame d'atout : la belote appartient forcément à
    // une seule équipe. Le moteur ne retient qu'un unique siège de belote.
    const state = craftGame(CAPOT_HANDS, { trump: 'S', taker: 0, dealer: 3 });
    const porteurs = ([0, 1, 2, 3] as Seat[]).filter(
      (seat) => state.deal.hands[seat].includes('KS') && state.deal.hands[seat].includes('QS'),
    );
    expect(porteurs).toEqual([1]);
    expect(state.deal.beloteSeat).toBe(1);
  });
});

// ═════════════════ §10 — fin de partie ═════════════════

describe('§10 — fin de partie', () => {
  const base: DealResult = {
    kind: 'success',
    dealer: 3,
    taker: 0,
    trump: 'S',
    raw: [0, 0],
    scored: [0, 0],
    litigeAdded: 0,
    litigeClaimed: 0,
    beloteTeam: null,
    tricksWon: [5, 3],
    totals: [0, 0],
  };

  it('T61 — une seule équipe dépasse la cible : elle gagne', () => {
    expect(findGameWinner([1012, 987], 1000, base)).toBe(0);
    expect(findGameWinner([987, 999], 1000, base)).toBeNull();
  });

  it('T62 — double dépassement : le plus haut total l’emporte (D37)', () => {
    expect(findGameWinner([1030, 1005], 1000, base)).toBe(0);
    expect(findGameWinner([1005, 1030], 1000, base)).toBe(1);
  });

  it('T63 — égalité parfaite au-delà de la cible : on rejoue une donne (D37)', () => {
    expect(findGameWinner([1010, 1010], 1000, base)).toBeNull();
  });

  it('T64 — une équipe capot ne gagne pas sur ses seuls 20 points de belote (D38)', () => {
    const capot: DealResult = { ...base, kind: 'capot-takers', tricksWon: [8, 0] };
    expect(findGameWinner([900, 1005], 1000, capot)).toBeNull();
  });

  it('T64 (bout en bout) — la partie continue après un capot subi qui franchit la cible', () => {
    const state = craftGame(CAPOT_HANDS, {
      trump: 'S',
      taker: 0,
      dealer: 3,
      scores: [0, 990],
    });
    const { step } = playAll(state, capotSequence());
    expect(step.state.scores).toEqual<ByTeam<number>>([252, 1010]);
    expect(step.state.status).toBe('playing');
    expect(step.state.winner).toBeNull();
    // La donne suivante peut être lancée : la partie n'est pas close.
    expect(() => startNextDeal(step.state, seeded(9))).not.toThrow();
  });

  it('§10 (bout en bout) — le capot conclut la partie quand la cible est franchie', () => {
    const state = craftGame(CAPOT_HANDS, {
      trump: 'S',
      taker: 0,
      dealer: 3,
      scores: [800, 0],
    });
    const { step, events } = playAll(state, capotSequence());
    expect(step.state.scores).toEqual<ByTeam<number>>([1052, 20]);
    expect(step.state.status).toBe('finished');
    expect(step.state.winner).toBe(0);
    expect(events.some((event) => event.type === 'game-end')).toBe(true);
  });

  it('§12.6 — une donne blanche ne doit pas empêcher de conclure une partie déjà gagnée', () => {
    // Pseudo-code §12.6 : le filtre « 0 pli » ne s'applique que si la donne est
    // un capot (`capotTeamThisDeal !== null`). Sur une donne blanche, une équipe
    // déjà au-dessus de la cible doit remporter la partie.
    const donneBlanche: DealResult = {
      ...base,
      kind: 'no-bid',
      taker: null,
      trump: null,
      tricksWon: [0, 0],
    };
    expect(findGameWinner([1005, 900], 1000, donneBlanche)).toBe(0);
  });

  it('D36 — la cible est configurable (501 comme 1000)', () => {
    expect(findGameWinner([505, 300], 501, base)).toBe(0);
    expect(findGameWinner([505, 300], 1000, base)).toBeNull();
  });
});
