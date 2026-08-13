/**
 * Vue d'un joueur sur la partie.
 *
 * Le serveur ne diffuse jamais `GameState` tel quel : il contient les mains de
 * tout le monde et le talon. `viewFor` en extrait ce qu'un siège donné a le
 * droit de voir. C'est la seule barrière anti-triche du jeu, elle est donc
 * volontairement explicite plutôt que « par omission ».
 */

import type { Card, Suit } from './cards.js';
import { playableCards } from './game.js';
import type { PlayedCard, Seat, TeamId } from './rules.js';
import type {
  BiddingRound,
  ByTeam,
  BySeat,
  CompletedTrick,
  DealPhase,
  DealResult,
  GameOptions,
  GameState,
} from './types.js';

export interface DealView {
  dealer: Seat;
  phase: DealPhase;
  round: BiddingRound;
  turn: Seat;
  /** Retourne visible tant qu'elle n'a pas été ramassée par le preneur. */
  turnedCard: Card | null;
  trump: Suit | null;
  taker: Seat | null;
  forcedTake: boolean;
  trickLeader: Seat;
  trick: PlayedCard[];
  trickNumber: number;
  lastTrick: CompletedTrick | null;
  /** Siège de la belote, révélé seulement après la première annonce. */
  beloteSeat: Seat | null;
  beloteProgress: 0 | 1 | 2;
  /** Points de cartes engrangés dans la donne en cours. */
  points: ByTeam<number>;
  handCounts: BySeat<number>;
  result: DealResult | null;
}

export interface GameView {
  options: GameOptions;
  status: 'playing' | 'finished';
  scores: ByTeam<number>;
  litigePot: number;
  dealNumber: number;
  winner: TeamId | null;
  history: DealResult[];
  deal: DealView;
  /** Siège du destinataire, et sa main. */
  seat: Seat;
  hand: Card[];
  /** Cartes jouables ici et maintenant ; vide si ce n'est pas son tour. */
  playable: Card[];
}

export function viewFor(state: GameState, seat: Seat): GameView {
  const { deal } = state;
  return {
    options: state.options,
    status: state.status,
    scores: state.scores,
    litigePot: state.litigePot,
    dealNumber: state.dealNumber,
    winner: state.winner,
    history: state.history,
    seat,
    hand: [...deal.hands[seat]],
    playable: playableCards(deal, seat),
    deal: {
      dealer: deal.dealer,
      phase: deal.phase,
      round: deal.round,
      turn: deal.turn,
      turnedCard: deal.turnedTaken ? null : deal.turnedCard,
      trump: deal.trump,
      taker: deal.taker,
      forcedTake: deal.forcedTake,
      trickLeader: deal.trickLeader,
      trick: deal.trick,
      trickNumber: deal.tricks.length + 1,
      lastTrick: deal.lastTrick,
      beloteSeat: deal.beloteProgress > 0 ? deal.beloteSeat : null,
      beloteProgress: deal.beloteProgress,
      points: deal.points,
      handCounts: [
        deal.hands[0].length,
        deal.hands[1].length,
        deal.hands[2].length,
        deal.hands[3].length,
      ],
      result: deal.result,
    },
  };
}
