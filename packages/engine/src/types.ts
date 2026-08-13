/** Types partagés du moteur, du serveur et du client. */

import type { Card, Suit } from './cards.js';
import type { PlayedCard, Seat, TeamId } from './rules.js';

/** Valeur indexée par siège. Le tuple évite les accès potentiellement absents. */
export type BySeat<T> = [T, T, T, T];
export type ByTeam<T> = [T, T];

/** Scores cibles proposés à la création d'une table. */
export const TARGET_SCORE_CHOICES = [301, 501, 1000, 2000] as const;
export type TargetScore = (typeof TARGET_SCORE_CHOICES)[number];

export interface GameOptions {
  /** Score à atteindre ou dépasser pour remporter la partie. */
  targetScore: number;
  /**
   * Variante « valet forcé » : si la retourne est un valet, le premier joueur
   * à parler prend d'office à la couleur de la retourne.
   */
  forcedJack: boolean;
}

export const DEFAULT_OPTIONS: GameOptions = {
  targetScore: 1000,
  forcedJack: false,
};

export type BiddingRound = 1 | 2;

/** `bidding` : enchères ; `playing` : les 8 plis ; `over` : donne décomptée. */
export type DealPhase = 'bidding' | 'playing' | 'over';

export interface CompletedTrick {
  index: number;
  leader: Seat;
  cards: PlayedCard[];
  winner: Seat;
  points: number;
}

/**
 * Issue d'une donne.
 * - `no-bid` : personne n'a pris, la donne est annulée ;
 * - `success` / `fail` : contrat rempli ou chuté ;
 * - `tie` : litige (égalité parfaite des totaux) ;
 * - `capot-takers` / `capot-defense` : les 8 plis pour un même camp.
 */
export type DealResultKind = 'no-bid' | 'success' | 'fail' | 'tie' | 'capot-takers' | 'capot-defense';

export interface DealResult {
  kind: DealResultKind;
  dealer: Seat;
  taker: Seat | null;
  trump: Suit | null;
  /** Totaux bruts avant application du barème (cartes + der + belote). */
  raw: ByTeam<number>;
  /** Points réellement marqués par chaque équipe sur cette donne. */
  scored: ByTeam<number>;
  /** Points versés à la cagnotte de litige. */
  litigeAdded: number;
  /** Cagnotte de litige encaissée par le vainqueur de la donne. */
  litigeClaimed: number;
  /** Équipe créditée du contrat de belote-rebelote, le cas échéant. */
  beloteTeam: TeamId | null;
  tricksWon: ByTeam<number>;
  /** Scores cumulés après la donne. */
  totals: ByTeam<number>;
}

export interface DealState {
  dealer: Seat;
  hands: BySeat<Card[]>;
  /** Cartes du talon non encore distribuées. */
  talon: Card[];
  turnedCard: Card;
  /** Vrai une fois la retourne ramassée par le preneur. */
  turnedTaken: boolean;
  phase: DealPhase;
  round: BiddingRound;
  /** Siège qui doit parler (enchères) ou jouer (plis). */
  turn: Seat;
  /** Nombre de « passe » consécutifs dans le tour d'enchères courant. */
  passes: number;
  trump: Suit | null;
  taker: Seat | null;
  /** Vrai quand la prise a été imposée par la règle du valet forcé. */
  forcedTake: boolean;
  trickLeader: Seat;
  trick: PlayedCard[];
  tricks: CompletedTrick[];
  lastTrick: CompletedTrick | null;
  /** Siège détenant roi + dame d'atout, s'il existe. */
  beloteSeat: Seat | null;
  /** 0 : rien annoncé, 1 : « belote », 2 : « rebelote ». */
  beloteProgress: 0 | 1 | 2;
  /** Points de cartes engrangés par chaque équipe (hors der et belote). */
  points: ByTeam<number>;
  result: DealResult | null;
}

export interface GameState {
  options: GameOptions;
  status: 'playing' | 'finished';
  scores: ByTeam<number>;
  /** Points en attente d'attribution à la suite d'un ou plusieurs litiges. */
  litigePot: number;
  dealNumber: number;
  deal: DealState;
  history: DealResult[];
  winner: TeamId | null;
}

export type GameAction =
  | { type: 'take'; seat: Seat; suit?: Suit }
  | { type: 'pass'; seat: Seat }
  | { type: 'play'; seat: Seat; card: Card };

/**
 * Événements émis par le moteur. Le serveur les relaie tels quels : le client
 * s'en sert pour cadencer ses animations (distribution, pose, ramassage…).
 */
export type GameEvent =
  | { type: 'deal-start'; dealer: Seat; turnedCard: Card }
  | { type: 'bid'; seat: Seat; taken: boolean; suit?: Suit; forced: boolean }
  | { type: 'bidding-round-2' }
  | { type: 'contract'; taker: Seat; trump: Suit; round: BiddingRound; forced: boolean }
  | { type: 'hands-completed' }
  | { type: 'no-bid' }
  | { type: 'card-played'; seat: Seat; card: Card }
  | { type: 'belote'; seat: Seat; step: 'belote' | 'rebelote' }
  | { type: 'trick-end'; trick: CompletedTrick }
  | { type: 'deal-end'; result: DealResult }
  | { type: 'game-end'; winner: TeamId };

export interface GameStep {
  state: GameState;
  events: GameEvent[];
}

/** Source d'aléa injectable, pour rendre les tests déterministes. */
export type Rng = () => number;
