/**
 * Machine à états d'une partie de belote.
 *
 * Le moteur est pur : `applyAction` ne mute rien, il renvoie un nouvel état et
 * la liste des événements survenus. Le serveur relaie ces événements au client,
 * qui s'en sert pour cadencer ses animations.
 */

import { DECK, rankOf, suitOf, type Card, type Suit } from './cards.js';
import {
  legalMoves,
  nextSeat,
  partnerOf,
  teamOf,
  trickPoints,
  trickWinner,
  type Seat,
  type TeamId,
} from './rules.js';
import { settleDeal } from './scoring.js';
import type {
  ByTeam,
  BySeat,
  DealResult,
  DealState,
  GameAction,
  GameEvent,
  GameOptions,
  GameState,
  GameStep,
  Rng,
} from './types.js';

/** Erreur d'action illégale : le serveur la traduit en message au client. */
export class IllegalActionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'IllegalActionError';
  }
}

const HAND_SIZE = 8;
const TRICKS_PER_DEAL = 8;
/** Découpage de la première salve de distribution : 3 cartes puis 2. */
const FIRST_DEAL_PACKETS = [3, 2];

export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const a = result[i]!;
    const b = result[j]!;
    result[i] = b;
    result[j] = a;
  }
  return result;
}

/** Sièges dans l'ordre de parole, en partant du voisin du donneur. */
function seatOrder(dealer: Seat): Seat[] {
  const order: Seat[] = [];
  let seat = nextSeat(dealer);
  for (let i = 0; i < 4; i += 1) {
    order.push(seat);
    seat = nextSeat(seat);
  }
  return order;
}

export function createGame(options: GameOptions, firstDealer: Seat, rng: Rng): GameStep {
  const { deal, events } = createDeal(firstDealer, options, rng);
  const state: GameState = {
    options,
    status: 'playing',
    scores: [0, 0],
    litigePot: 0,
    dealNumber: 1,
    deal,
    history: [],
    winner: null,
  };
  return { state, events };
}

/** Démarre la donne suivante ; le donneur passe au joueur suivant. */
export function startNextDeal(state: GameState, rng: Rng): GameStep {
  if (state.status !== 'playing') throw new IllegalActionError('La partie est terminée');
  if (state.deal.phase !== 'over') throw new IllegalActionError('La donne en cours n’est pas terminée');
  const { deal, events } = createDeal(nextSeat(state.deal.dealer), state.options, rng);
  return {
    state: { ...state, deal, dealNumber: state.dealNumber + 1 },
    events,
  };
}

function createDeal(dealer: Seat, options: GameOptions, rng: Rng): { deal: DealState; events: GameEvent[] } {
  const deck = shuffle(DECK, rng);
  const hands: BySeat<Card[]> = [[], [], [], []];
  const order = seatOrder(dealer);
  let cursor = 0;
  for (const packet of FIRST_DEAL_PACKETS) {
    for (const seat of order) {
      hands[seat].push(...deck.slice(cursor, cursor + packet));
      cursor += packet;
    }
  }
  const turnedCard = deck[cursor]!;
  const talon = deck.slice(cursor + 1);

  const deal: DealState = {
    dealer,
    hands,
    talon,
    turnedCard,
    turnedTaken: false,
    phase: 'bidding',
    round: 1,
    turn: order[0]!,
    passes: 0,
    trump: null,
    taker: null,
    forcedTake: false,
    trickLeader: order[0]!,
    trick: [],
    tricks: [],
    lastTrick: null,
    beloteSeat: null,
    beloteProgress: 0,
    points: [0, 0],
    result: null,
  };

  const events: GameEvent[] = [{ type: 'deal-start', dealer, turnedCard }];

  // Variante « valet forcé » : la prise est imposée au premier à parler, sans
  // choix de couleur ni possibilité de passer.
  if (options.forcedJack && rankOf(turnedCard) === 'J') {
    const taker = deal.turn;
    events.push({ type: 'bid', seat: taker, taken: true, suit: suitOf(turnedCard), forced: true });
    award(deal, taker, suitOf(turnedCard), true, events);
  }

  return { deal, events };
}

/** Attribue le contrat, complète les mains et ouvre la phase de jeu. */
function award(deal: DealState, taker: Seat, trump: Suit, forced: boolean, events: GameEvent[]): void {
  const round = deal.round;
  deal.taker = taker;
  deal.trump = trump;
  deal.forcedTake = forced;
  deal.turnedTaken = true;
  events.push({ type: 'contract', taker, trump, round, forced });

  // Le preneur ramasse la retourne (même hors atout au 2e tour) puis deux
  // cartes ; les autres en reçoivent trois. Le talon est vidé exactement.
  deal.hands[taker].push(deal.turnedCard);
  for (const seat of seatOrder(deal.dealer)) {
    const count = seat === taker ? 2 : 3;
    deal.hands[seat].push(...deal.talon.splice(0, count));
  }
  for (const seat of [0, 1, 2, 3] as Seat[]) {
    if (deal.hands[seat].length !== HAND_SIZE) {
      throw new Error(`Distribution incohérente : ${deal.hands[seat].length} cartes au siège ${seat}`);
    }
  }

  deal.beloteSeat = findBeloteSeat(deal.hands, trump);
  deal.phase = 'playing';
  // L'entame revient au joueur à côté du donneur, jamais au preneur.
  deal.trickLeader = seatOrder(deal.dealer)[0]!;
  deal.turn = deal.trickLeader;
  events.push({ type: 'hands-completed' });
}

function findBeloteSeat(hands: BySeat<Card[]>, trump: Suit): Seat | null {
  for (const seat of [0, 1, 2, 3] as Seat[]) {
    const hand = hands[seat];
    if (hand.includes(`K${trump}` as Card) && hand.includes(`Q${trump}` as Card)) return seat;
  }
  return null;
}

export function applyAction(state: GameState, action: GameAction): GameStep {
  if (state.status !== 'playing') throw new IllegalActionError('La partie est terminée');
  const deal = cloneDeal(state.deal);
  const events: GameEvent[] = [];

  if (action.type === 'take' || action.type === 'pass') {
    applyBid(deal, action, events);
  } else {
    applyPlay(deal, action.seat, action.card, events);
  }

  if (deal.phase !== 'over') {
    return { state: { ...state, deal }, events };
  }
  return finishDeal(state, deal, events);
}

function applyBid(deal: DealState, action: GameAction & { type: 'take' | 'pass' }, events: GameEvent[]): void {
  if (deal.phase !== 'bidding') throw new IllegalActionError('Les enchères sont closes');
  if (action.seat !== deal.turn) throw new IllegalActionError('Ce n’est pas à vous de parler');

  if (action.type === 'pass') {
    events.push({ type: 'bid', seat: action.seat, taken: false, forced: false });
    deal.passes += 1;
    if (deal.passes < 4) {
      deal.turn = nextSeat(deal.turn);
      return;
    }
    if (deal.round === 1) {
      deal.round = 2;
      deal.passes = 0;
      deal.turn = seatOrder(deal.dealer)[0]!;
      events.push({ type: 'bidding-round-2' });
      return;
    }
    // Personne n'a pris en deux tours : la donne est annulée.
    deal.phase = 'over';
    events.push({ type: 'no-bid' });
    return;
  }

  const turnedSuit = suitOf(deal.turnedCard);
  let trump: Suit;
  if (deal.round === 1) {
    if (action.suit && action.suit !== turnedSuit) {
      throw new IllegalActionError('Au premier tour, on ne prend qu’à la couleur de la retourne');
    }
    trump = turnedSuit;
  } else {
    if (!action.suit) throw new IllegalActionError('Il faut choisir une couleur');
    if (action.suit === turnedSuit) {
      throw new IllegalActionError('La couleur de la retourne est interdite au second tour');
    }
    trump = action.suit;
  }
  events.push({ type: 'bid', seat: action.seat, taken: true, suit: trump, forced: false });
  award(deal, action.seat, trump, false, events);
}

function applyPlay(deal: DealState, seat: Seat, card: Card, events: GameEvent[]): void {
  if (deal.phase !== 'playing') throw new IllegalActionError('Ce n’est pas la phase de jeu');
  if (seat !== deal.turn) throw new IllegalActionError('Ce n’est pas à vous de jouer');
  const trump = deal.trump!;
  const hand = deal.hands[seat];
  if (!hand.includes(card)) throw new IllegalActionError('Vous n’avez pas cette carte');
  if (!legalMoves(hand, deal.trick, trump, seat).includes(card)) {
    throw new IllegalActionError('Cette carte n’est pas jouable ici');
  }

  deal.hands[seat] = hand.filter((held) => held !== card);
  deal.trick = [...deal.trick, { seat, card }];
  events.push({ type: 'card-played', seat, card });

  if (seat === deal.beloteSeat && suitOf(card) === trump && (rankOf(card) === 'K' || rankOf(card) === 'Q')) {
    deal.beloteProgress = (deal.beloteProgress + 1) as 0 | 1 | 2;
    events.push({ type: 'belote', seat, step: deal.beloteProgress === 1 ? 'belote' : 'rebelote' });
  }

  if (deal.trick.length < 4) {
    deal.turn = nextSeat(deal.turn);
    return;
  }

  const winner = trickWinner(deal.trick, trump);
  const isLastTrick = deal.tricks.length === TRICKS_PER_DEAL - 1;
  const points = trickPoints(deal.trick, trump);
  const completed = {
    index: deal.tricks.length,
    leader: deal.trickLeader,
    cards: deal.trick,
    winner,
    points,
  };
  deal.tricks = [...deal.tricks, completed];
  deal.lastTrick = completed;
  deal.points[teamOf(winner)] += points;
  deal.trick = [];
  deal.trickLeader = winner;
  deal.turn = winner;
  events.push({ type: 'trick-end', trick: completed });

  if (isLastTrick) deal.phase = 'over';
}

/** Décompte la donne, met à jour les scores et détecte la fin de partie. */
function finishDeal(state: GameState, deal: DealState, events: GameEvent[]): GameStep {
  const scores: ByTeam<number> = [...state.scores];
  let litigePot = state.litigePot;
  let result: DealResult;

  if (deal.taker === null || deal.trump === null) {
    result = {
      kind: 'no-bid',
      dealer: deal.dealer,
      taker: null,
      trump: null,
      raw: [0, 0],
      scored: [0, 0],
      litigeAdded: 0,
      litigeClaimed: 0,
      beloteTeam: null,
      tricksWon: [0, 0],
      totals: scores,
    };
  } else {
    const tricksWon: ByTeam<number> = [0, 0];
    for (const trick of deal.tricks) tricksWon[teamOf(trick.winner)] += 1;
    const beloteTeam = deal.beloteSeat === null ? null : teamOf(deal.beloteSeat);
    const settlement = settleDeal({
      takerTeam: teamOf(deal.taker),
      cardPoints: deal.points,
      tricksWon,
      lastTrickWinner: deal.tricks[deal.tricks.length - 1]!.winner,
      beloteTeam,
      litigePot,
    });
    scores[0] += settlement.scored[0];
    scores[1] += settlement.scored[1];
    litigePot = litigePot - settlement.litigeClaimed + settlement.litigeAdded;
    result = {
      kind: settlement.kind,
      dealer: deal.dealer,
      taker: deal.taker,
      trump: deal.trump,
      raw: settlement.raw,
      scored: settlement.scored,
      litigeAdded: settlement.litigeAdded,
      litigeClaimed: settlement.litigeClaimed,
      beloteTeam,
      tricksWon,
      totals: scores,
    };
  }

  deal.result = result;
  events.push({ type: 'deal-end', result });

  const winner = findGameWinner(scores, state.options.targetScore, result);
  const next: GameState = {
    ...state,
    scores,
    litigePot,
    deal,
    history: [...state.history, result],
    status: winner === null ? 'playing' : 'finished',
    winner,
  };
  if (winner !== null) {
    events.push({ type: 'game-end', winner });
  }
  return { state: next, events };
}

/**
 * Détermine le vainqueur de la partie, ou `null` s'il faut jouer une donne de
 * plus. Une équipe capotée sur cette donne ne peut pas conclure la partie sur
 * ses seuls points de belote, et une égalité parfaite au-delà de la cible se
 * rejoue.
 */
export function findGameWinner(
  scores: ByTeam<number>,
  targetScore: number,
  result: DealResult,
): TeamId | null {
  // Une donne blanche ne fait perdre aucun pli à personne : elle ne doit pas
  // bloquer une équipe qui avait déjà atteint la cible.
  const capoted = (team: TeamId): boolean =>
    result.kind !== 'no-bid' && result.tricksWon[team] === 0;
  const eligible = ([0, 1] as TeamId[]).filter(
    (team) => scores[team] >= targetScore && !capoted(team),
  );
  if (eligible.length === 0) return null;
  if (eligible.length === 1) return eligible[0]!;
  if (scores[0] === scores[1]) return null;
  return scores[0] > scores[1] ? 0 : 1;
}

function cloneDeal(deal: DealState): DealState {
  return {
    ...deal,
    hands: [[...deal.hands[0]], [...deal.hands[1]], [...deal.hands[2]], [...deal.hands[3]]],
    talon: [...deal.talon],
    trick: [...deal.trick],
    tricks: [...deal.tricks],
    points: [...deal.points],
  };
}

/** Cartes que `seat` peut jouer maintenant ; vide si ce n'est pas son tour. */
export function playableCards(deal: DealState, seat: Seat): Card[] {
  if (deal.phase !== 'playing' || deal.turn !== seat || deal.trump === null) return [];
  return legalMoves(deal.hands[seat], deal.trick, deal.trump, seat);
}

export { partnerOf, teamOf, nextSeat };
