/**
 * Gestion des tables en mémoire.
 *
 * Le serveur est l'unique autorité : il détient `GameState` complet et n'envoie
 * à chaque joueur que `viewFor(state, seat)`. Toute action reçue est rejouée
 * par le moteur, qui refuse lui-même les coups illégaux — le client ne fait
 * que proposer.
 */

import { randomInt, randomUUID } from 'node:crypto';

import {
  applyAction,
  createGame,
  IllegalActionError,
  playableCards,
  startNextDeal,
  viewFor,
  type Card,
  type GameEvent,
  type GameOptions,
  type GameState,
  type PlayerInfo,
  type RoomStatus,
  type RoomView,
  type Rng,
  type Seat,
  type Suit,
  type SyncPayload,
} from '@belotom/engine';

/** Délai laissé à un joueur pour parler ou poser une carte. */
const TURN_TIMEOUT_MS = 45_000;
/** Temps d'affichage du récapitulatif avant la donne suivante. */
const NEXT_DEAL_DELAY_MS = 10_000;
/** Une table sans aucun joueur connecté est recyclée au bout de ce délai. */
const EMPTY_ROOM_TTL_MS = 15 * 60_000;

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 4;
const MAX_NAME_LENGTH = 16;
const SEATS: readonly Seat[] = [0, 1, 2, 3];

export const TARGET_SCORES = [301, 501, 1000, 2000];

interface ServerPlayer {
  id: string;
  name: string;
  seat: Seat | null;
  socketId: string | null;
  ready: boolean;
  disconnectedAt: number | null;
}

interface Room {
  code: string;
  hostId: string;
  status: RoomStatus;
  options: GameOptions;
  players: ServerPlayer[];
  game: GameState | null;
  turnTimer: NodeJS.Timeout | null;
  turnDeadline: number | null;
  nextDealTimer: NodeJS.Timeout | null;
  nextDealDeadline: number | null;
  emptySince: number | null;
}

export interface Emitter {
  toSocket(socketId: string, payload: SyncPayload): void;
  notice(socketId: string, message: string, tone: 'info' | 'error'): void;
}

/** Aléa adossé au générateur cryptographique de Node. */
const rng: Rng = () => randomInt(0, 2 ** 31) / 2 ** 31;

export class RoomError extends Error {}

export function sanitizeName(raw: string): string {
  const name = raw.trim().replace(/\s+/g, ' ').slice(0, MAX_NAME_LENGTH);
  if (name.length === 0) throw new RoomError('Il faut un pseudo');
  return name;
}

export function sanitizeOptions(raw: GameOptions): GameOptions {
  const targetScore = Number(raw?.targetScore);
  if (!TARGET_SCORES.includes(targetScore)) {
    throw new RoomError('Score cible invalide');
  }
  return { targetScore, forcedJack: Boolean(raw?.forcedJack) };
}

export class RoomManager {
  private readonly rooms = new Map<string, Room>();
  /** socketId -> table et joueur, pour retrouver le contexte sans le client. */
  private readonly sessions = new Map<string, { code: string; playerId: string }>();

  constructor(private readonly emitter: Emitter) {
    setInterval(() => this.sweep(), 60_000).unref();
  }

  createRoom(socketId: string, name: string, options: GameOptions): { code: string; playerId: string } {
    const room: Room = {
      code: this.freshCode(),
      hostId: '',
      status: 'lobby',
      options: sanitizeOptions(options),
      players: [],
      game: null,
      turnTimer: null,
      turnDeadline: null,
      nextDealTimer: null,
      nextDealDeadline: null,
      emptySince: null,
    };
    const player = this.addPlayer(room, socketId, sanitizeName(name));
    room.hostId = player.id;
    this.rooms.set(room.code, room);
    this.broadcast(room, []);
    return { code: room.code, playerId: player.id };
  }

  joinRoom(
    socketId: string,
    code: string,
    name: string,
    playerId?: string,
  ): { code: string; playerId: string } {
    const room = this.requireRoom(code);
    const existing = playerId ? room.players.find((candidate) => candidate.id === playerId) : undefined;

    if (existing) {
      // Reconnexion : le siège et l'état de la partie sont conservés.
      if (existing.socketId && existing.socketId !== socketId) {
        this.emitter.notice(existing.socketId, 'Votre place a été reprise sur un autre appareil', 'error');
        this.sessions.delete(existing.socketId);
      }
      existing.socketId = socketId;
      existing.disconnectedAt = null;
      existing.name = sanitizeName(name);
      room.emptySince = null;
      this.sessions.set(socketId, { code: room.code, playerId: existing.id });
      this.broadcast(room, []);
      return { code: room.code, playerId: existing.id };
    }

    if (room.players.length >= 4) throw new RoomError('Cette table est complète');
    if (room.status !== 'lobby') throw new RoomError('La partie a déjà commencé');
    const player = this.addPlayer(room, socketId, sanitizeName(name));
    this.broadcast(room, []);
    return { code: room.code, playerId: player.id };
  }

  setSeat(socketId: string, seat: Seat | null): void {
    const { room, player } = this.requireSession(socketId);
    if (room.status === 'playing') throw new RoomError('Impossible de changer de place en cours de partie');
    if (seat !== null && room.players.some((other) => other !== player && other.seat === seat)) {
      throw new RoomError('Cette place est déjà prise');
    }
    player.seat = seat;
    this.broadcast(room, []);
  }

  setOptions(socketId: string, options: GameOptions): void {
    const { room, player } = this.requireSession(socketId);
    if (player.id !== room.hostId) throw new RoomError('Seul l’hôte peut changer les options');
    if (room.status === 'playing') throw new RoomError('La partie est en cours');
    room.options = sanitizeOptions(options);
    this.broadcast(room, []);
  }

  startGame(socketId: string): void {
    const { room, player } = this.requireSession(socketId);
    if (player.id !== room.hostId) throw new RoomError('Seul l’hôte peut lancer la partie');
    if (room.status === 'playing') throw new RoomError('La partie est déjà lancée');
    const seated = room.players.filter((candidate) => candidate.seat !== null);
    if (seated.length !== 4) throw new RoomError('Il faut quatre joueurs assis');

    const step = createGame(room.options, SEATS[randomInt(0, 4)]!, rng);
    room.game = step.state;
    room.status = 'playing';
    for (const candidate of room.players) candidate.ready = false;
    this.afterGameChange(room, step.events);
  }

  bid(socketId: string, action: 'take' | 'pass', suit?: Suit): void {
    const { room, player } = this.requireSession(socketId);
    const seat = this.requireSeat(room, player);
    this.runAction(room, action === 'take' ? { type: 'take', seat, ...(suit ? { suit } : {}) } : { type: 'pass', seat });
  }

  play(socketId: string, card: Card): void {
    const { room, player } = this.requireSession(socketId);
    const seat = this.requireSeat(room, player);
    this.runAction(room, { type: 'play', seat, card });
  }

  /** Le joueur a lu le récapitulatif de manche et veut enchaîner. */
  markReady(socketId: string): void {
    const { room, player } = this.requireSession(socketId);
    if (!room.game || room.game.deal.phase !== 'over' || room.status !== 'playing') return;
    player.ready = true;
    const waiting = room.players.filter(
      (candidate) => candidate.seat !== null && candidate.socketId !== null && !candidate.ready,
    );
    if (waiting.length === 0) {
      this.beginNextDeal(room);
    } else {
      this.broadcast(room, []);
    }
  }

  leave(socketId: string): void {
    const session = this.sessions.get(socketId);
    if (!session) return;
    const room = this.rooms.get(session.code);
    this.sessions.delete(socketId);
    if (!room) return;
    const player = room.players.find((candidate) => candidate.id === session.playerId);
    if (!player) return;

    room.players = room.players.filter((candidate) => candidate !== player);
    if (room.status === 'playing') {
      // Une table de belote ne se joue pas à trois : la partie est abandonnée.
      this.abortGame(room, `${player.name} a quitté la table`);
    }
    if (room.players.length === 0) {
      this.destroy(room);
      return;
    }
    if (room.hostId === player.id) room.hostId = room.players[0]!.id;
    this.broadcast(room, []);
  }

  disconnect(socketId: string): void {
    const session = this.sessions.get(socketId);
    if (!session) return;
    this.sessions.delete(socketId);
    const room = this.rooms.get(session.code);
    if (!room) return;
    const player = room.players.find((candidate) => candidate.id === session.playerId);
    if (!player) return;
    player.socketId = null;
    player.disconnectedAt = Date.now();
    // En lobby, une déconnexion libère la place ; en partie, le siège est gardé
    // le temps que le joueur revienne.
    if (room.status === 'lobby') {
      room.players = room.players.filter((candidate) => candidate !== player);
      if (room.players.length === 0) {
        this.destroy(room);
        return;
      }
      if (room.hostId === player.id) room.hostId = room.players[0]!.id;
    }
    if (room.players.every((candidate) => candidate.socketId === null)) {
      room.emptySince = Date.now();
    }
    this.broadcast(room, []);
  }

  // ── interne ────────────────────────────────────────────────────────────

  private addPlayer(room: Room, socketId: string, name: string): ServerPlayer {
    const taken = new Set(room.players.map((candidate) => candidate.seat));
    const seat = SEATS.find((candidate) => !taken.has(candidate)) ?? null;
    const player: ServerPlayer = {
      id: randomUUID(),
      name,
      seat,
      socketId,
      ready: false,
      disconnectedAt: null,
    };
    room.players.push(player);
    room.emptySince = null;
    this.sessions.set(socketId, { code: room.code, playerId: player.id });
    return player;
  }

  private runAction(room: Room, action: Parameters<typeof applyAction>[1]): void {
    if (!room.game || room.status !== 'playing') throw new RoomError('Aucune partie en cours');
    try {
      const step = applyAction(room.game, action);
      room.game = step.state;
      this.afterGameChange(room, step.events);
    } catch (error) {
      if (error instanceof IllegalActionError) throw new RoomError(error.message);
      throw error;
    }
  }

  /** Recalcule les minuteries et diffuse le nouvel état après chaque action. */
  private afterGameChange(room: Room, events: GameEvent[]): void {
    const game = room.game!;
    this.clearTimers(room);

    if (game.status === 'finished') {
      room.status = 'finished';
    } else if (game.deal.phase === 'over') {
      for (const player of room.players) player.ready = false;
      room.nextDealDeadline = Date.now() + NEXT_DEAL_DELAY_MS;
      room.nextDealTimer = setTimeout(() => this.beginNextDeal(room), NEXT_DEAL_DELAY_MS);
    } else {
      room.turnDeadline = Date.now() + TURN_TIMEOUT_MS;
      room.turnTimer = setTimeout(() => this.autoPlay(room), TURN_TIMEOUT_MS);
    }

    this.broadcast(room, events);
  }

  private beginNextDeal(room: Room): void {
    if (!room.game || room.game.deal.phase !== 'over' || room.status !== 'playing') return;
    const step = startNextDeal(room.game, rng);
    room.game = step.state;
    for (const player of room.players) player.ready = false;
    this.afterGameChange(room, step.events);
  }

  /**
   * Un joueur qui ne répond pas ne doit pas bloquer les trois autres : on passe
   * pour lui aux enchères, et on joue sa première carte jouable ensuite.
   */
  private autoPlay(room: Room): void {
    if (!room.game || room.status !== 'playing') return;
    const { deal } = room.game;
    const seat = deal.turn;
    try {
      if (deal.phase === 'bidding') {
        this.runAction(room, { type: 'pass', seat });
      } else if (deal.phase === 'playing') {
        const card = playableCards(deal, seat)[0];
        if (card) this.runAction(room, { type: 'play', seat, card });
      }
      this.noticeAll(room, 'Temps écoulé : le coup a été joué automatiquement', 'info');
    } catch {
      // Une action automatique invalide ne doit jamais faire tomber le serveur.
    }
  }

  private abortGame(room: Room, reason: string): void {
    this.clearTimers(room);
    room.game = null;
    room.status = 'lobby';
    for (const player of room.players) player.ready = false;
    this.noticeAll(room, `Partie interrompue : ${reason}`, 'error');
  }

  private clearTimers(room: Room): void {
    if (room.turnTimer) clearTimeout(room.turnTimer);
    if (room.nextDealTimer) clearTimeout(room.nextDealTimer);
    room.turnTimer = null;
    room.nextDealTimer = null;
    room.turnDeadline = null;
    room.nextDealDeadline = null;
  }

  private broadcast(room: Room, events: GameEvent[]): void {
    const view = this.roomView(room);
    for (const player of room.players) {
      if (!player.socketId) continue;
      const game =
        room.game && player.seat !== null ? viewFor(room.game, player.seat) : null;
      this.emitter.toSocket(player.socketId, { room: view, game, events });
    }
  }

  private noticeAll(room: Room, message: string, tone: 'info' | 'error'): void {
    for (const player of room.players) {
      if (player.socketId) this.emitter.notice(player.socketId, message, tone);
    }
  }

  private roomView(room: Room): RoomView {
    const players: PlayerInfo[] = room.players.map((player) => ({
      id: player.id,
      name: player.name,
      seat: player.seat,
      connected: player.socketId !== null,
      isHost: player.id === room.hostId,
      readyForNextDeal: player.ready,
    }));
    return {
      code: room.code,
      status: room.status,
      options: room.options,
      hostId: room.hostId,
      players,
      turnDeadline: room.turnDeadline,
      nextDealDeadline: room.nextDealDeadline,
    };
  }

  private requireRoom(code: string): Room {
    const room = this.rooms.get(code.trim().toUpperCase());
    if (!room) throw new RoomError('Aucune table avec ce code');
    return room;
  }

  private requireSession(socketId: string): { room: Room; player: ServerPlayer } {
    const session = this.sessions.get(socketId);
    if (!session) throw new RoomError('Vous n’êtes à aucune table');
    const room = this.rooms.get(session.code);
    if (!room) throw new RoomError('Cette table n’existe plus');
    const player = room.players.find((candidate) => candidate.id === session.playerId);
    if (!player) throw new RoomError('Vous n’êtes plus à cette table');
    return { room, player };
  }

  private requireSeat(room: Room, player: ServerPlayer): Seat {
    if (player.seat === null) throw new RoomError('Vous êtes spectateur');
    return player.seat;
  }

  private freshCode(): string {
    for (let attempt = 0; attempt < 100; attempt += 1) {
      let code = '';
      for (let i = 0; i < CODE_LENGTH; i += 1) {
        code += CODE_ALPHABET[randomInt(0, CODE_ALPHABET.length)];
      }
      if (!this.rooms.has(code)) return code;
    }
    throw new RoomError('Impossible de créer une table pour le moment');
  }

  private destroy(room: Room): void {
    this.clearTimers(room);
    this.rooms.delete(room.code);
  }

  private sweep(): void {
    const now = Date.now();
    for (const room of [...this.rooms.values()]) {
      if (room.emptySince !== null && now - room.emptySince > EMPTY_ROOM_TTL_MS) {
        this.destroy(room);
      }
    }
  }
}
