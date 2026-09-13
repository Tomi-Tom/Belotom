/**
 * Une table figée, pour les tests de rendu.
 *
 * Une donne en cours, atout cœur pris par le siège 0 (Chloé, le destinataire
 * de la vue), cinquième pli : l'état qui porte le plus d'affichage à la fois —
 * le HUD, le tapis, les scores et les sièges y ont tous quelque chose à dire.
 */

import type { GameView, RoomView } from '@belotom/engine';

export const FIXTURE_ROOM: RoomView = {
  code: 'ABCD',
  status: 'playing',
  options: { targetScore: 501, forcedJack: false },
  hostId: 'p0',
  players: [
    {
      id: 'p0',
      name: 'Chloé',
      seat: 0,
      connected: true,
      isHost: true,
      readyForNextDeal: false,
      away: false,
      isBot: false,
      standIn: false,
    },
    {
      id: 'p1',
      name: 'Denis',
      seat: 1,
      connected: true,
      isHost: false,
      readyForNextDeal: false,
      away: false,
      isBot: false,
      standIn: false,
    },
    {
      id: 'p2',
      name: 'Alice',
      seat: 2,
      connected: true,
      isHost: false,
      readyForNextDeal: false,
      away: false,
      isBot: false,
      standIn: false,
    },
    {
      id: 'p3',
      name: 'Bruno',
      seat: 3,
      connected: true,
      isHost: false,
      readyForNextDeal: false,
      away: false,
      isBot: false,
      standIn: false,
    },
  ],
  turnDeadline: null,
  turnDurationMs: 45_000,
  nextDealDeadline: null,
  pausedBy: null,
  pauseUntil: null,
  spectators: [],
  maxSpectators: 8,
};

export const FIXTURE_GAME: GameView = {
  options: FIXTURE_ROOM.options,
  status: 'playing',
  scores: [180, 140],
  litigePot: 0,
  dealNumber: 3,
  winner: null,
  history: [],
  deal: {
    dealer: 3,
    phase: 'playing',
    round: 1,
    turn: 0,
    passes: 0,
    turnedCard: null,
    trump: 'H',
    taker: 0,
    forcedTake: false,
    trickLeader: 0,
    trick: [],
    trickNumber: 5,
    tricks: [],
    lastTrick: null,
    beloteSeat: null,
    beloteProgress: 0,
    points: [90, 60],
    handCounts: [4, 4, 4, 4],
    result: null,
  },
  seat: 0,
  hand: ['7H', '8H', '9H', '10H'],
  playable: ['7H', '8H', '9H', '10H'],
  spectating: false,
};
