/**
 * Contrat de transport entre le serveur et le client.
 *
 * Ces types ne contiennent aucune logique : ils vivent avec le moteur parce
 * qu'ils sont le seul vocabulaire partagé par les deux bouts de la connexion.
 */

import type { Card, Suit } from './cards.js';
import type { Seat } from './rules.js';
import type { GameEvent, GameOptions } from './types.js';
import type { GameView } from './views.js';

export type RoomStatus = 'lobby' | 'playing' | 'finished';

export interface PlayerInfo {
  id: string;
  name: string;
  seat: Seat | null;
  connected: boolean;
  isHost: boolean;
  /** Vrai quand le joueur a validé la fin de manche et attend la suivante. */
  readyForNextDeal: boolean;
  /** Vrai quand le joueur s'est déclaré absent et a mis la table en pause. */
  away: boolean;
  /** Vrai quand la place est tenue par un robot. */
  isBot: boolean;
  /** Vrai quand un robot joue à la place d'un joueur déconnecté. */
  standIn: boolean;
}

export interface RoomView {
  code: string;
  status: RoomStatus;
  options: GameOptions;
  hostId: string;
  players: PlayerInfo[];
  /** Horodatage (ms) de l'expiration du tour courant, `null` si aucun compte à rebours. */
  turnDeadline: number | null;
  /** Durée d'un tour, pour que le client dessine le bon compte à rebours. */
  turnDurationMs: number;
  /** Horodatage (ms) du passage automatique à la donne suivante. */
  nextDealDeadline: number | null;
  /** Identifiant public du joueur qui a mis la table en pause, s'il y en a un. */
  pausedBy: string | null;
  /** Horodatage (ms) de la reprise automatique après une pause. */
  pauseUntil: number | null;
  /**
   * Ceux qui regardent sans jouer.
   *
   * Diffusé à tout le monde : savoir qu'on est observé fait partie de la table.
   * Le contraire — des spectateurs invisibles — serait désagréable pour les
   * joueurs et inutile pour les curieux, qui ne se verraient pas eux-mêmes.
   */
  spectators: SpectatorInfo[];
  /** Combien de personnes peuvent regarder en même temps. */
  maxSpectators: number;
}

/** Un spectateur, vu de la table : un nom, et rien de plus. */
export interface SpectatorInfo {
  id: string;
  name: string;
}

export interface SyncPayload {
  room: RoomView;
  /** Vue personnelle du destinataire, `null` tant que la partie n'a pas démarré. */
  game: GameView | null;
  /** Événements survenus depuis le dernier `sync`, pour cadencer les animations. */
  events: GameEvent[];
}

/**
 * Chemin du canal WebSocket natif.
 *
 * Distinct de celui de Socket.IO pour que les deux transports cohabitent le
 * temps de la bascule.
 */
export const CHANNEL_PATH = '/ws';

export type Ack<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export interface JoinResult {
  code: string;
  /** Identifiant public, sert à se reconnaître dans `RoomView.players`. */
  playerId: string;
  /**
   * Jeton secret de reconnexion, connu du seul destinataire. Il n'apparaît
   * jamais dans `RoomView` : sinon un voisin de table pourrait reprendre la
   * place et la main d'un autre joueur.
   */
  token: string;
}

export interface ClientToServerEvents {
  'room:create': (
    payload: { name: string; options: GameOptions },
    ack: (result: Ack<JoinResult>) => void,
  ) => void;
  'room:join': (
    payload: { code: string; name: string; token?: string },
    ack: (result: Ack<JoinResult>) => void,
  ) => void;
  'room:seat': (payload: { seat: Seat | null }, ack: (result: Ack<null>) => void) => void;
  /** Installe un robot sur une place libre, pour compléter la table. */
  /** Redistribue les places au hasard, donc les équipes. Hôte seulement. */
  'room:shuffle': (payload: Record<string, never>, ack: (result: Ack<null>) => void) => void;
  /**
   * Un spectateur prend la place d'un robot, qu'il désigne.
   *
   * Rejoindre une partie en cours se fait toujours en spectateur : on voit le
   * tapis, les scores et qui joue mal avant de choisir. Prendre une place au
   * hasard, comme c'était fait, revenait à hériter d'une main sans savoir si
   * elle valait mieux que celle d'à côté.
   */
  'room:take-seat': (
    payload: { seat: Seat },
    ack: (result: Ack<JoinResult>) => void,
  ) => void;
  /**
   * Qui répond, et depuis quand.
   *
   * Sert au diagnostic, pas au jeu. Un hébergement en fonctions peut démarrer
   * plusieurs processus, chacun avec ses propres tables en mémoire : deux
   * joueurs qui tombent sur deux processus ne se voient pas, et l'un des deux
   * lit « aucune table avec ce code » pour une table qui existe. Sans ce
   * renseignement, c'est indémontrable depuis l'extérieur.
   */
  'debug:instance': (
    payload: Record<string, never>,
    ack: (result: Ack<{ instance: string; uptimeSec: number; rooms: number; sockets: number }>) => void,
  ) => void;
  'room:add-bot': (payload: { seat: Seat }, ack: (result: Ack<null>) => void) => void;
  /** Retire le robot assis à cette place. */
  'room:remove-bot': (payload: { seat: Seat }, ack: (result: Ack<null>) => void) => void;
  'room:options': (payload: { options: GameOptions }, ack: (result: Ack<null>) => void) => void;
  'room:start': (payload: Record<string, never>, ack: (result: Ack<null>) => void) => void;
  /** Ramène une table dont la partie est finie au salon, pour une revanche. */
  'room:rematch': (payload: Record<string, never>, ack: (result: Ack<null>) => void) => void;
  'room:leave': (payload: Record<string, never>, ack: (result: Ack<null>) => void) => void;
  /** Met la table en pause le temps d'une absence, ou reprend la partie. */
  'room:away': (payload: { away: boolean }, ack: (result: Ack<null>) => void) => void;
  'game:bid': (
    payload: { action: 'take' | 'pass'; suit?: Suit },
    ack: (result: Ack<null>) => void,
  ) => void;
  'game:play': (payload: { card: Card }, ack: (result: Ack<null>) => void) => void;
  'game:ready': (payload: Record<string, never>, ack: (result: Ack<null>) => void) => void;
}

export interface ServerToClientEvents {
  sync: (payload: SyncPayload) => void;
  notice: (payload: { message: string; tone: 'info' | 'error' }) => void;
}
