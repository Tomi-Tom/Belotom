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
  chooseBid,
  chooseCard,
  createGame,
  IllegalActionError,
  playableCards,
  startNextDeal,
  thinkingDelay,
  displayHold,
  spectatorView,
  DEAL_SUMMARY_MS,
  viewFor,
  DECK,
  type Card,
  type GameAction,
  type GameEvent,
  type GameOptions,
  type GameState,
  type JoinResult,
  type PlayerInfo,
  type RoomStatus,
  type RoomView,
  type Rng,
  type Seat,
  type Suit,
  type SyncPayload,
  SUITS,
} from '@belotom/engine';

/** Délai laissé à un joueur pour parler ou poser une carte. */
const TURN_TIMEOUT_MS = 45_000;
/** Une table sans aucun joueur connecté est recyclée au bout de ce délai. */
const EMPTY_ROOM_TTL_MS = 15 * 60_000;
/**
 * Délai avant qu'un robot ne prenne la main d'un joueur déconnecté. Assez long
 * pour absorber une coupure de réseau, assez court pour ne pas figer la table.
 */
const STAND_IN_DELAY_MS = 15_000;
/**
 * Sursis d'une place au salon après une déconnexion.
 *
 * Assez long pour absorber une coupure de réseau — et surtout celle que
 * l'hébergement impose de lui-même toutes les cinq minutes — assez court pour
 * qu'une place réellement abandonnée ne bloque personne.
 */
const LOBBY_GRACE_MS = 45_000;
/**
 * Durée maximale d'une absence. Au-delà, la partie reprend seule : mieux vaut
 * jouer une carte à la place d'un joueur parti que bloquer trois personnes.
 */
const PAUSE_MS = 3 * 60_000;
/**
 * Nombre d'absences accordées à un joueur pour une partie. Sans plafond, un
 * seul joueur peut geler la table indéfiniment en enchaînant les pauses, et
 * prendre les trois autres en otage.
 */
const MAX_PAUSES_PER_GAME = 2;
/** Garde-fous contre la création de tables en boucle. */
/** Deux spectateurs par table : au-delà, ce n'est plus une table (R-spect). */
const MAX_SPECTATORS = 2;

const MAX_ROOMS = 500;
const MAX_ROOMS_PER_ORIGIN_PER_MINUTE = 5;
/** Tables simultanées tolérées depuis une même origine. */
const MAX_ROOMS_PER_ORIGIN = 8;
/**
 * Tentatives d'entrée tolérées par minute. Le jeton de reconnexion fait
 * 122 bits, la force brute est illusoire ; ce plafond évite surtout qu'un
 * client emballé ne martèle le serveur.
 */
const MAX_JOINS_PER_ORIGIN_PER_MINUTE = 40;

/** Noms des robots, dans l'ordre où ils s'installent. */
const BOT_NAMES = ['Robert', 'Ginette', 'Marcel', 'Odette', 'Suzanne', 'Gaston'];

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 4;
const MAX_NAME_LENGTH = 16;
const SEATS: readonly Seat[] = [0, 1, 2, 3];

export const TARGET_SCORES = [301, 501, 1000, 2000];

interface ServerPlayer {
  /** Identifiant public, diffusé dans `RoomView`. */
  id: string;
  /** Jeton secret de reconnexion, jamais diffusé aux autres joueurs. */
  token: string;
  name: string;
  seat: Seat | null;
  socketId: string | null;
  ready: boolean;
  away: boolean;
  /** Une place tenue par un robot : aucun socket, joué par le serveur. */
  isBot: boolean;
  /** Absences qu'il reste à ce joueur pour la partie en cours. */
  pausesLeft: number;
  /** Un robot joue temporairement à la place de ce joueur déconnecté. */
  standIn: boolean;
  standInTimer: NodeJS.Timeout | null;
  disconnectedAt: number | null;
  /**
   * Libération différée de la place, au salon.
   *
   * Une coupure de quelques secondes ne doit pas coûter son siège, son jeton ni
   * son rôle d'hôte : au retour, ce ne serait plus une reconnexion mais une
   * arrivée, sur une table qui a parfois cessé d'exister entre-temps.
   */
  lobbyTimer: NodeJS.Timeout | null;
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
  pausedBy: string | null;
  pauseUntil: number | null;
  pauseTimer: NodeJS.Timeout | null;
  botTimer: NodeJS.Timeout | null;
  /** Temps de tour restant, mis de côté le temps d'une pause. */
  turnRemainingMs: number | null;
  /**
   * Instant où les clients auront fini de montrer ce qu'on leur a envoyé.
   *
   * Le client retient chaque envoi le temps de l'animer (`displayHold`), et
   * les envois s'enchaînent dans une file. On tient ici la même comptabilité
   * pour qu'un robot ne commence à réfléchir qu'une fois le tapis lisible, et
   * que le compte à rebours du récapitulatif soit vu en entier.
   */
  displayUntil: number;
  /** Origine de la création, pour le bridage. */
  origin: string;
  emptySince: number | null;
  /**
   * Ceux qui regardent sans jouer.
   *
   * Deux au maximum : au-delà, la table devient une salle et le canal envoie
   * autant de messages qu'il y a de curieux, pour un jeu qui se joue à quatre.
   */
  spectators: Spectator[];
}

/** Un spectateur : un socket, un nom, et rien d'autre. Il n'a pas de siège. */
interface Spectator {
  id: string;
  name: string;
  socketId: string;
}

export interface Emitter {
  toSocket(socketId: string, payload: SyncPayload): void;
  notice(socketId: string, message: string, tone: 'info' | 'error'): void;
}

/** Aléa adossé au générateur cryptographique de Node. */
const rng: Rng = () => randomInt(0, 2 ** 31) / 2 ** 31;

export class RoomError extends Error {}

/**
 * Ce que le serveur joue pour un joueur dont le temps est écoulé.
 *
 * Aux enchères, il passe : on n'engage pas quelqu'un sur un contrat qu'il n'a
 * pas choisi. En jeu, il joue la carte que choisirait un robot à sa place —
 * la première carte jouable, dans l'ordre de la donne, pouvait être un as
 * jeté sur un pli perdu.
 */
export function timeoutAction(game: GameState): GameAction | null {
  const { deal } = game;
  const seat = deal.turn;
  if (deal.phase === 'bidding') return { type: 'pass', seat };
  if (deal.phase !== 'playing' || playableCards(deal, seat).length === 0) return null;
  return { type: 'play', seat, card: chooseCard(viewFor(game, seat)) };
}

export function sanitizeName(raw: unknown): string {
  if (typeof raw !== 'string') throw new RoomError('Pseudo invalide');
  const name = raw.trim().replace(/\s+/g, ' ').slice(0, MAX_NAME_LENGTH);
  if (name.length === 0) throw new RoomError('Il faut un pseudo');
  return name;
}

/** Un siège reçu du réseau doit être l'un des quatre, ou aucun. */
export function sanitizeSeat(raw: unknown): Seat | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== 'number' || !SEATS.includes(raw as Seat)) {
    throw new RoomError('Siège invalide');
  }
  return raw as Seat;
}

/**
 * Une couleur d'atout inconnue ferait sortir le moteur de son domaine : le
 * décompte ne retomberait plus sur 152 et la donne se figerait. On refuse donc
 * à la frontière plutôt que de compter sur le moteur.
 */
export function sanitizeSuit(raw: unknown): Suit {
  if (typeof raw !== 'string' || !SUITS.includes(raw as Suit)) {
    throw new RoomError('Couleur invalide');
  }
  return raw as Suit;
}

export function sanitizeCode(raw: unknown): string {
  if (typeof raw !== 'string') throw new RoomError('Code invalide');
  const code = raw.trim().toUpperCase();
  if (code.length !== CODE_LENGTH) throw new RoomError('Code invalide');
  return code;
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
  /** origine -> horodatages des tables créées, pour brider les rafales. */
  private readonly creations = new Map<string, number[]>();
  /** origine -> horodatages des tentatives d'entrée. */
  private readonly joins = new Map<string, number[]>();

  constructor(private readonly emitter: Emitter) {
    // `unref` n'existe pas partout : dans un Worker, `setInterval` rend un
    // nombre. On l'appelle donc si — et seulement si — l'hôte le propose.
    const sweeper: unknown = setInterval(() => this.sweep(), 60_000);
    (sweeper as { unref?: () => void }).unref?.();
  }

  createRoom(
    socketId: string,
    name: string,
    options: GameOptions,
    /**
     * Ce qui identifie l'auteur au-delà du socket : une adresse, en général.
     * Le bridage porte là-dessus, car ouvrir un socket neuf ne coûte rien.
     */
    origin: string = socketId,
  ): JoinResult {
    this.detach(socketId);
    this.throttleCreation(origin);
    if (this.rooms.size >= MAX_ROOMS) throw new RoomError('Trop de tables ouvertes, réessayez plus tard');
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
      pausedBy: null,
      pauseUntil: null,
      pauseTimer: null,
      botTimer: null,
      turnRemainingMs: null,
      displayUntil: 0,
      origin,
      emptySince: null,
      spectators: [],
    };
    const player = this.addPlayer(room, socketId, sanitizeName(name));
    room.hostId = player.id;
    this.rooms.set(room.code, room);
    this.broadcast(room, []);
    return { code: room.code, playerId: player.id, token: player.token };
  }

  joinRoom(
    socketId: string,
    code: string,
    name: string,
    token?: string,
    origin: string = socketId,
  ): JoinResult {
    this.throttleJoin(origin);
    const room = this.requireRoom(code);
    const existing =
      typeof token === 'string' && token.length > 0
        ? room.players.find((candidate) => candidate.token === token)
        : undefined;
    this.detach(socketId, existing ? room : undefined);

    if (existing) {
      // Reconnexion : le siège et l'état de la partie sont conservés.
      if (existing.socketId && existing.socketId !== socketId) {
        this.emitter.notice(existing.socketId, 'Votre place a été reprise sur un autre appareil', 'error');
        this.sessions.delete(existing.socketId);
      }
      existing.socketId = socketId;
      existing.disconnectedAt = null;
      // Le sursis a rempli son office : la place est reprise par son titulaire.
      if (existing.lobbyTimer) {
        clearTimeout(existing.lobbyTimer);
        existing.lobbyTimer = null;
      }
      // Deux joueurs qui portent le même nom à la même table, c'est une
      // confusion offerte : on garde l'ancien pseudo plutôt que de l'accepter.
      existing.name = this.availableName(room, existing, sanitizeName(name));
      room.emptySince = null;
      this.sessions.set(socketId, { code: room.code, playerId: existing.id });
      if (existing.standIn) {
        this.noticeAll(room, `${existing.name} est de retour et reprend sa main`, 'info');
      }
      this.endStandIn(existing);
      // Le retour d'un joueur réveille la table : minuteries et robots
      // repartent, y compris si plus personne n'était connecté.
      this.armTimers(room);
      this.broadcast(room, []);
      return { code: room.code, playerId: existing.id, token: existing.token };
    }

    // Une partie en cours s'observe avant de s'y asseoir.
    //
    // On entrait d'office à la place du premier robot venu. C'est le mauvais
    // ordre : quand il y a plusieurs robots, hériter d'une main au hasard sans
    // avoir vu le tapis ni les scores revient à jouer une partie qu'on n'a pas
    // choisie. On regarde donc, et `takeSeat` sert à choisir sa place.
    if (room.status === 'playing') return this.watch(room, socketId, sanitizeName(name));

    if (room.players.length >= 4) {
      // La table est pleine mais la partie n'a pas commencé : on regarde.
      return this.watch(room, socketId, sanitizeName(name));
    }

    const player = this.addPlayer(room, socketId, sanitizeName(name));
    this.broadcast(room, []);
    return { code: room.code, playerId: player.id, token: player.token };
  }

  /**
   * Un spectateur s'assoit à la place d'un robot qu'il a désigné.
   *
   * C'est le seul chemin vers un siège en cours de partie, et il part toujours
   * du banc de touche : on a vu la table avant de choisir.
   */
  takeSeat(socketId: string, requested: Seat): JoinResult {
    const seat = sanitizeSeat(requested);
    if (seat === null) throw new RoomError('Siège invalide');

    const session = this.sessions.get(socketId);
    if (!session) throw new RoomError('Vous n’êtes à aucune table');
    const room = this.rooms.get(session.code);
    if (!room) throw new RoomError('Cette table n’existe plus');

    const watcher = room.spectators.find((entry) => entry.socketId === socketId);
    if (!watcher) throw new RoomError('Seuls les spectateurs peuvent prendre une place');

    const target = room.players.find((candidate) => candidate.seat === seat);
    if (!target) throw new RoomError('Cette place n’existe pas');
    if (!target.isBot) throw new RoomError('Cette place est tenue par un joueur');

    room.spectators = room.spectators.filter((entry) => entry !== watcher);
    return this.replaceBot(room, target, socketId, watcher.name);
  }

  /**
   * Un humain prend la place d'un robot, en pleine partie.
   *
   * Le siège, la main et tout ce qui est joué restent les mêmes : c'est une
   * substitution de joueur, pas une nouvelle donne. Le jeton change, puisque
   * c'est désormais quelqu'un d'autre qui tient la place — et le robot n'en
   * avait aucun usage.
   */
  private replaceBot(room: Room, bot: ServerPlayer, socketId: string, name: string): JoinResult {
    const token = randomUUID();
    bot.isBot = false;
    bot.standIn = false;
    bot.socketId = socketId;
    bot.token = token;
    bot.name = this.availableName(room, bot, name);
    bot.disconnectedAt = null;
    bot.away = false;
    bot.ready = false;

    this.sessions.set(socketId, { code: room.code, playerId: bot.id });
    room.emptySince = null;
    this.noticeAll(room, `${bot.name} remplace un robot et reprend sa main`, 'info');
    // La table repart : les minuteries d'un siège humain ne sont pas celles
    // d'un robot, et le tour en cours doit être rendu à son nouveau titulaire.
    this.armTimers(room);
    this.broadcast(room, []);
    return { code: room.code, playerId: bot.id, token };
  }

  /**
   * Entrer comme spectateur.
   *
   * On ne devient pas spectateur par choix mais par circonstance : la table est
   * pleine, ou la partie a commencé sans robot à remplacer. Le refus sec
   * (« cette table est complète ») laissait un ami avec un code valide devant
   * une porte close, ce qui est la pire réponse possible à quelqu'un qu'on
   * vient d'inviter.
   */
  private watch(room: Room, socketId: string, name: string): JoinResult {
    if (room.spectators.length >= MAX_SPECTATORS) {
      throw new RoomError('Cette table est complète, et déjà suivie par deux spectateurs');
    }
    const id = randomUUID();
    room.spectators.push({ id, name: name.length > 0 ? name : 'Spectateur', socketId });
    this.sessions.set(socketId, { code: room.code, playerId: id });
    this.broadcast(room, []);
    // Le jeton d'un spectateur ne rend aucune place : il n'en tient aucune.
    return { code: room.code, playerId: id, token: '' };
  }

  /** Nombre de tables vivantes, pour la sonde de santé. */
  size(): number {
    return this.rooms.size;
  }

  setSeat(socketId: string, requested: Seat | null): void {
    const seat = sanitizeSeat(requested);
    const { room, player } = this.requireSession(socketId);
    if (room.status === 'playing') throw new RoomError('Impossible de changer de place en cours de partie');
    if (seat !== null && room.players.some((other) => other !== player && other.seat === seat)) {
      throw new RoomError('Cette place est déjà prise');
    }
    player.seat = seat;
    this.broadcast(room, []);
  }

  /**
   * Redistribue les quatre places au hasard.
   *
   * À la belote, les équipes ne se choisissent pas : ce sont les sièges qui les
   * font, le zéro avec le deux contre le un avec le trois. Mélanger les places
   * mélange donc les équipes, et c'est la seule façon de le faire sans inventer
   * une notion d'équipe que le jeu n'a pas.
   *
   * Le tirage est refait tant qu'il rend la disposition de départ, quand une
   * autre existe : un bouton « mélanger » qui ne change rien une fois sur
   * vingt-quatre passe pour cassé.
   */
  shuffleSeats(socketId: string): void {
    const { room, player } = this.requireSession(socketId);
    if (player.id !== room.hostId) throw new RoomError('Seul l’hôte mélange les équipes');
    if (room.status === 'playing') throw new RoomError('La partie est en cours');
    if (room.players.length < 2) throw new RoomError('Il faut être au moins deux');

    const before = room.players.map((entry) => entry.seat);
    const seats: Seat[] = [0, 1, 2, 3];

    for (let attempt = 0; attempt < 12; attempt += 1) {
      // Fisher-Yates : chaque permutation a la même chance de sortir.
      for (let i = seats.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        const a = seats[i];
        const b = seats[j];
        if (a === undefined || b === undefined) continue;
        seats[i] = b;
        seats[j] = a;
      }
      room.players.forEach((entry, index) => {
        entry.seat = seats[index] ?? null;
      });
      const changed = room.players.some((entry, index) => entry.seat !== before[index]);
      if (changed) break;
    }

    // Un joueur qui s'était déclaré prêt ne l'est plus : il vient de changer de
    // partenaire, et c'est exactement le moment de le laisser en juger.
    for (const entry of room.players) entry.ready = false;
    this.broadcast(room, []);
  }

  /** Installe un robot sur une place libre, pour jouer à moins de quatre. */
  addBot(socketId: string, requested: Seat): void {
    const seat = sanitizeSeat(requested);
    if (seat === null) throw new RoomError('Siège invalide');
    const { room, player } = this.requireSession(socketId);
    // Composer la table est une décision d'hôte : sans ce garde-fou, n'importe
    // qui peut retirer un robot juste avant le lancement et bloquer la partie.
    if (player.id !== room.hostId) throw new RoomError('Seul l’hôte gère les robots');
    if (room.status === 'playing') throw new RoomError('La partie est en cours');
    if (room.players.length >= 4) throw new RoomError('Cette table est complète');
    if (room.players.some((player) => player.seat === seat)) {
      throw new RoomError('Cette place est déjà prise');
    }

    const taken = new Set(room.players.map((player) => player.name));
    const name = BOT_NAMES.find((candidate) => !taken.has(candidate)) ?? 'Robot';
    room.players.push({
      id: randomUUID(),
      token: randomUUID(),
      name,
      seat,
      socketId: null,
      ready: false,
      away: false,
      pausesLeft: MAX_PAUSES_PER_GAME,
      isBot: true,
      standIn: false,
      standInTimer: null,
      disconnectedAt: null,
      lobbyTimer: null,
    });
    this.broadcast(room, []);
  }

  removeBot(socketId: string, requested: Seat): void {
    const seat = sanitizeSeat(requested);
    const { room, player } = this.requireSession(socketId);
    if (player.id !== room.hostId) throw new RoomError('Seul l’hôte gère les robots');
    if (room.status === 'playing') throw new RoomError('La partie est en cours');
    const bot = room.players.find((player) => player.seat === seat && player.isBot);
    if (!bot) throw new RoomError('Aucun robot à cette place');
    room.players = room.players.filter((player) => player !== bot);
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
    // Une pause oubliée d'une partie précédente gèlerait la nouvelle.
    this.dropPause(room);
    room.turnRemainingMs = null;
    const seated = room.players.filter((candidate) => candidate.seat !== null);
    if (seated.length !== 4) throw new RoomError('Il faut quatre joueurs assis');

    const step = createGame(room.options, SEATS[randomInt(0, 4)]!, rng);
    room.game = step.state;
    room.status = 'playing';
    for (const candidate of room.players) {
      candidate.ready = false;
      candidate.pausesLeft = MAX_PAUSES_PER_GAME;
    }
    this.afterGameChange(room, step.events);
  }

  /**
   * Ramène la table au salon après une partie. On ne relance pas directement :
   * un joueur a pu partir entre-temps, et l'équipe peut vouloir changer les
   * réglages avant la revanche.
   */
  rematch(socketId: string): void {
    const { room, player } = this.requireSession(socketId);
    if (player.id !== room.hostId) throw new RoomError('Seul l’hôte peut lancer une revanche');
    if (room.status !== 'finished') throw new RoomError('La partie n’est pas terminée');
    this.clearTimers(room);
    this.dropPause(room);
    room.turnRemainingMs = null;
    room.game = null;
    room.status = 'lobby';
    for (const candidate of room.players) candidate.ready = false;
    this.broadcast(room, []);
  }

  /**
   * Absence déclarée : la table s'arrête au lieu de jouer à la place du joueur.
   * Seul l'absent peut reprendre, et la pause se lève d'elle-même au bout de
   * trois minutes pour ne pas retenir les autres indéfiniment.
   */
  setAway(socketId: string, away: boolean): void {
    if (typeof away !== 'boolean') throw new RoomError('Demande d’absence invalide');
    const { room, player } = this.requireSession(socketId);
    if (room.status !== 'playing') throw new RoomError('Aucune partie en cours');

    if (away) {
      if (room.pausedBy) throw new RoomError('La partie est déjà en pause');
      if (player.pausesLeft <= 0) {
        throw new RoomError('Vous avez épuisé vos pauses pour cette partie');
      }
      player.pausesLeft -= 1;
      player.away = true;
      room.pausedBy = player.id;
      room.pauseUntil = Date.now() + PAUSE_MS;
      // On met le sablier de côté : s'absenter ne doit pas rendre du temps de
      // réflexion, sinon la pause devient une réserve d'analyse illimitée.
      room.turnRemainingMs =
        room.turnDeadline === null ? null : Math.max(2_000, room.turnDeadline - Date.now());
      this.clearTimers(room);
      room.pauseTimer = setTimeout(() => this.resume(room), PAUSE_MS);
      this.noticeAll(room, `${player.name} s’absente un instant`, 'info');
      this.broadcast(room, []);
      return;
    }

    if (room.pausedBy !== player.id) {
      throw new RoomError('Seul le joueur absent peut reprendre la partie');
    }
    this.resume(room);
  }

  bid(socketId: string, action: 'take' | 'pass', suit?: Suit): void {
    if (action !== 'take' && action !== 'pass') throw new RoomError('Enchère invalide');
    const chosen = suit === undefined ? undefined : sanitizeSuit(suit);
    const { room, player } = this.requireSession(socketId);
    const seat = this.requireSeat(room, player);
    this.runAction(
      room,
      action === 'take'
        ? { type: 'take', seat, ...(chosen ? { suit: chosen } : {}) }
        : { type: 'pass', seat },
    );
  }

  play(socketId: string, card: Card): void {
    if (typeof card !== 'string' || !DECK.includes(card)) throw new RoomError('Carte invalide');
    const { room, player } = this.requireSession(socketId);
    const seat = this.requireSeat(room, player);
    this.runAction(room, { type: 'play', seat, card });
  }

  /** Le joueur a lu le récapitulatif de manche et veut enchaîner. */
  markReady(socketId: string): void {
    const { room, player } = this.requireSession(socketId);
    if (room.pausedBy) throw new RoomError('La partie est en pause');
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

    this.removePlayer(room, player);
  }

  disconnect(socketId: string): void {
    const session = this.sessions.get(socketId);
    if (!session) return;
    this.sessions.delete(socketId);
    const room = this.rooms.get(session.code);
    if (!room) return;
    const player = room.players.find((candidate) => candidate.id === session.playerId);
    if (!player) {
      // Un spectateur qui s'en va ne laisse rien derrière lui : ni siège à
      // garder, ni délai de reconnexion à tenir.
      const before = room.spectators.length;
      room.spectators = room.spectators.filter((watcher) => watcher.socketId !== socketId);
      if (room.spectators.length !== before) this.broadcast(room, []);
      return;
    }
    player.socketId = null;
    player.disconnectedAt = Date.now();
    // Une pause n'a de sens que si celui qui l'a demandée est là pour revenir :
    // parti, il ne peut plus retenir les trois autres.
    if (room.pausedBy === player.id) this.resume(room);
    // En partie, le siège est gardé : un robot joue le temps que le joueur
    // revienne, plutôt que de laisser la table attendre dans le vide.
    if (room.status === 'playing') {
      player.standInTimer = setTimeout(() => this.beginStandIn(room, player), STAND_IN_DELAY_MS);
    }
    // Au salon, la place est gardée un moment plutôt que rendue tout de suite.
    //
    // Elle était libérée à la seconde, et la table détruite avec elle quand son
    // créateur était seul à l'attendre. Or une connexion tombe pour toutes
    // sortes de raisons qui ne sont pas un départ : un tunnel, un changement de
    // réseau, et surtout le recyclage que la plateforme impose d'elle-même
    // toutes les cinq minutes. Le créateur revenait alors sur une table qui
    // n'existait plus, et l'ami qui tapait le code lisait « aucune table avec
    // ce code » — pour une table créée deux minutes plus tôt.
    if (room.status === 'lobby') {
      if (player.lobbyTimer) clearTimeout(player.lobbyTimer);
      player.lobbyTimer = setTimeout(() => {
        player.lobbyTimer = null;
        // Toujours absent : cette fois la place repart pour de bon. La table,
        // elle, reste au ménage périodique, qui lui laisse un quart d'heure.
        if (player.socketId !== null) return;
        room.players = room.players.filter((candidate) => candidate !== player);
        if (room.players.length > 0 && room.hostId === player.id) {
          room.hostId = room.players[0]?.id ?? room.hostId;
        }
        this.broadcast(room, []);
      }, LOBBY_GRACE_MS);
    }
    if (room.players.every((candidate) => candidate.socketId === null)) {
      room.emptySince = Date.now();
    }
    // Plus personne pour regarder : on suspend minuteries et robots.
    this.armTimers(room);
    this.broadcast(room, []);
  }

  // ── interne ────────────────────────────────────────────────────────────

  /**
   * Détache le socket de la table où il se trouvait éventuellement.
   * Sans cela, un même socket peut semer des tables où il reste inscrit comme
   * connecté : elles ne deviennent jamais vides et ne sont jamais recyclées.
   */
  /** Retire ce socket de la liste des spectateurs, où qu'il regarde. */
  private dropSpectator(socketId: string): void {
    for (const room of this.rooms.values()) {
      const before = room.spectators.length;
      room.spectators = room.spectators.filter((watcher) => watcher.socketId !== socketId);
      if (room.spectators.length !== before) this.broadcast(room, []);
    }
  }

  private detach(socketId: string, keep?: Room): void {
    const session = this.sessions.get(socketId);
    if (!session) return;
    const room = this.rooms.get(session.code);
    if (room && room === keep) return;
    this.sessions.delete(socketId);
    if (!room) return;
    const player = room.players.find((candidate) => candidate.id === session.playerId);
    if (!player) {
      // La session appartenait à un spectateur : rien à retirer d'une table,
      // juste un observateur à décrocher.
      this.dropSpectator(socketId);
      return;
    }
    this.removePlayer(room, player);
  }

  private throttleJoin(origin: string): void {
    const now = Date.now();
    const recent = (this.joins.get(origin) ?? []).filter((at) => now - at < 60_000);
    if (recent.length >= MAX_JOINS_PER_ORIGIN_PER_MINUTE) {
      throw new RoomError('Trop de tentatives, patientez un instant');
    }
    recent.push(now);
    this.joins.set(origin, recent);
  }

  private throttleCreation(origin: string): void {
    const now = Date.now();
    const recent = (this.creations.get(origin) ?? []).filter((at) => now - at < 60_000);
    if (recent.length >= MAX_ROOMS_PER_ORIGIN_PER_MINUTE) {
      throw new RoomError('Trop de tables créées, patientez une minute');
    }
    recent.push(now);
    this.creations.set(origin, recent);
    // Une même origine ne peut pas non plus accaparer les tables vivantes.
    const held = [...this.rooms.values()].filter((room) => room.origin === origin).length;
    if (held >= MAX_ROOMS_PER_ORIGIN) {
      throw new RoomError('Trop de tables ouvertes depuis cette connexion');
    }
  }

  private addPlayer(room: Room, socketId: string, name: string): ServerPlayer {
    const taken = new Set(room.players.map((candidate) => candidate.seat));
    const seat = SEATS.find((candidate) => !taken.has(candidate)) ?? null;
    const player: ServerPlayer = {
      id: randomUUID(),
      token: randomUUID(),
      name,
      seat,
      socketId,
      ready: false,
      away: false,
      pausesLeft: MAX_PAUSES_PER_GAME,
      isBot: false,
      standIn: false,
      standInTimer: null,
      disconnectedAt: null,
      lobbyTimer: null,
    };
    room.players.push(player);
    room.emptySince = null;
    this.sessions.set(socketId, { code: room.code, playerId: player.id });
    return player;
  }

  private runAction(room: Room, action: Parameters<typeof applyAction>[1]): void {
    if (!room.game || room.status !== 'playing') throw new RoomError('Aucune partie en cours');
    // Les autres sont derrière un voile pendant la pause : celui qui l'a
    // demandée ne doit pas continuer à jouer pour autant.
    if (room.pausedBy) throw new RoomError('La partie est en pause');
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
    if (game.status === 'finished') room.status = 'finished';
    const now = Date.now();
    room.displayUntil = Math.max(now, room.displayUntil) + displayHold(events);
    if (game.deal.phase === 'over' && game.status !== 'finished') {
      for (const player of room.players) player.ready = false;
    }
    this.armTimers(room);
    this.broadcast(room, events);
  }

  /**
   * Arme ce qui doit tourner à cet instant : rien pendant une pause, rien
   * quand plus personne ne regarde, sinon le compte à rebours du tour et, le
   * cas échéant, le robot dont c'est le tour.
   */
  private armTimers(room: Room): void {
    this.clearTimers(room);
    if (!room.game || room.status !== 'playing') return;
    if (room.pausedBy || !this.hasAudience(room)) return;

    // Ce que les clients ont encore à montrer avant que la table soit lisible.
    const showing = Math.max(0, room.displayUntil - Date.now());

    if (room.game.deal.phase === 'over') {
      // Le récapitulatif ne commence qu'une fois le dernier pli ramassé : sans
      // cela, son compte à rebours entamait ses premières secondes en coulisse.
      // Une donne blanche n'a rien à récapituler : le message « on redonne »
      // (compté dans `showing`) suffit, et on redonne aussitôt après.
      const blank = room.game.deal.result?.kind === 'no-bid';
      const delay = showing + (blank ? 0 : DEAL_SUMMARY_MS);
      room.nextDealDeadline = Date.now() + delay;
      room.nextDealTimer = setTimeout(() => this.beginNextDeal(room), delay);
      return;
    }
    // Le temps de tour d'un joueur ne court pas pendant qu'il regarde encore
    // le pli précédent se ramasser. Un temps mis de côté pendant une pause
    // l'inclut déjà.
    const budget = room.turnRemainingMs ?? TURN_TIMEOUT_MS + showing;
    room.turnRemainingMs = null;
    room.turnDeadline = Date.now() + budget;
    room.turnTimer = setTimeout(() => this.autoPlay(room), budget);
    this.scheduleBot(room, showing);
  }

  /** Successeur de l'hôte qui s'en va : un humain de préférence. */
  private nextHost(room: Room, leaving: ServerPlayer): string {
    const others = room.players.filter((candidate) => candidate !== leaving);
    const human = others.find((candidate) => !candidate.isBot);
    return (human ?? others[0])?.id ?? leaving.id;
  }

  private beginNextDeal(room: Room): void {
    if (!room.game || room.game.deal.phase !== 'over' || room.status !== 'playing') return;
    const step = startNextDeal(room.game, rng);
    room.game = step.state;
    for (const player of room.players) player.ready = false;
    this.afterGameChange(room, step.events);
  }

  /**
   * Un joueur qui ne répond pas ne doit pas bloquer les trois autres : voir
   * `timeoutAction`.
   */
  private autoPlay(room: Room): void {
    if (!room.game || room.status !== 'playing') return;
    try {
      const action = timeoutAction(room.game);
      if (action) this.runAction(room, action);
      this.noticeAll(room, 'Temps écoulé : le coup a été joué automatiquement', 'info');
    } catch {
      // Une action automatique invalide ne doit jamais faire tomber le serveur.
    }
  }

  /**
   * Départ définitif d'un joueur.
   *
   * En salon, la place se libère. En partie, elle devient celle d'un robot :
   * une belote ne se joue pas à trois, mais abandonner la partie des trois
   * autres parce que l'un s'en va serait pire que de la finir avec un
   * remplaçant.
   */
  private removePlayer(room: Room, player: ServerPlayer): void {
    if (room.pausedBy === player.id) this.resume(room);
    this.endStandIn(player);

    if (room.status === 'playing') {
      player.isBot = true;
      player.socketId = null;
      // Le jeton part avec le joueur : la place ne lui appartient plus.
      player.token = randomUUID();
      if (room.hostId === player.id) room.hostId = this.nextHost(room, player);
      this.noticeAll(room, `${player.name} a quitté la table, un robot prend sa place`, 'info');
      this.armTimers(room);
      this.broadcast(room, []);
      return;
    }

    room.players = room.players.filter((candidate) => candidate !== player);
    if (room.players.length === 0) {
      this.destroy(room);
      return;
    }
    if (room.hostId === player.id) room.hostId = this.nextHost(room, player);
    this.broadcast(room, []);
  }

  /** Un robot prend la main du joueur déconnecté. */
  private beginStandIn(room: Room, player: ServerPlayer): void {
    player.standInTimer = null;
    if (player.socketId !== null || room.status !== 'playing') return;
    player.standIn = true;
    this.noticeAll(room, `${player.name} est déconnecté, un robot joue à sa place`, 'info');
    this.armTimers(room);
    this.broadcast(room, []);
  }

  private endStandIn(player: ServerPlayer): void {
    if (player.standInTimer) clearTimeout(player.standInTimer);
    player.standInTimer = null;
    player.standIn = false;
  }

  /** Un siège piloté par le serveur : robot en titre ou remplaçant. */
  private isAutomated(player: ServerPlayer | undefined): boolean {
    return Boolean(player && (player.isBot || player.standIn));
  }

  /** Au moins un joueur suit la partie depuis un écran. */
  private hasAudience(room: Room): boolean {
    return room.players.some((player) => player.socketId !== null);
  }

  /**
   * Fait jouer le robot dont c'est le tour : il attend que le tapis soit
   * lisible (`showing`), puis réfléchit, pour que la table respire. Le robot ne
   * voit que sa propre vue : il ne peut pas s'appuyer sur les mains adverses.
   */
  private scheduleBot(room: Room, showing: number): void {
    if (!room.game || room.status !== 'playing' || room.pausedBy) return;
    const { deal } = room.game;
    if (deal.phase === 'over') return;
    if (!this.isAutomated(room.players.find((candidate) => candidate.seat === deal.turn))) return;
    // La réflexion simulée doit correspondre à ce que le robot a réellement à
    // décider : passer se voit vite, prendre se pèse, un coup sans alternative
    // ne se fait pas attendre. L'enchère est donc décidée dès maintenant — la
    // table ne peut pas changer d'ici là sans réarmer cette minuterie.
    let bid: ReturnType<typeof chooseBid> | undefined;
    let kind: 'pass' | 'take' | 'forced' | 'play';
    if (deal.phase === 'bidding') {
      bid = chooseBid(viewFor(room.game, deal.turn));
      kind = bid.action;
    } else {
      kind = playableCards(deal, deal.turn).length <= 1 ? 'forced' : 'play';
    }
    room.botTimer = setTimeout(
      () => this.playBot(room, bid),
      showing + thinkingDelay(Math.random, kind),
    );
  }

  private playBot(room: Room, planned?: ReturnType<typeof chooseBid>): void {
    room.botTimer = null;
    if (!room.game || room.status !== 'playing' || room.pausedBy) return;
    const { deal } = room.game;
    const seat = deal.turn;
    const player = room.players.find((candidate) => candidate.seat === seat);
    if (!this.isAutomated(player) || deal.phase === 'over') return;

    const view = viewFor(room.game, seat);
    try {
      if (deal.phase === 'bidding') {
        const bid = planned ?? chooseBid(view);
        this.runAction(
          room,
          bid.action === 'take'
            ? { type: 'take', seat, ...(bid.suit ? { suit: bid.suit } : {}) }
            : { type: 'pass', seat },
        );
      } else {
        this.runAction(room, { type: 'play', seat, card: chooseCard(view) });
      }
    } catch (error) {
      // Un robot qui bafouille ne doit jamais figer la table : la minuterie
      // d'inactivité prendra le relais.
      console.error('Robot bloqué :', error);
    }
  }

  /** Lève la pause et relance les minuteries de jeu. */
  private resume(room: Room): void {
    if (!room.pausedBy) return;
    const player = room.players.find((candidate) => candidate.id === room.pausedBy);
    if (player) player.away = false;
    room.pausedBy = null;
    room.pauseUntil = null;
    if (room.pauseTimer) clearTimeout(room.pauseTimer);
    room.pauseTimer = null;
    this.armTimers(room);
    this.broadcast(room, []);
  }

  private dropPause(room: Room): void {
    if (room.pauseTimer) clearTimeout(room.pauseTimer);
    room.pauseTimer = null;
    room.pausedBy = null;
    room.pauseUntil = null;
    for (const player of room.players) player.away = false;
  }

  private clearTimers(room: Room): void {
    if (room.turnTimer) clearTimeout(room.turnTimer);
    if (room.nextDealTimer) clearTimeout(room.nextDealTimer);
    if (room.botTimer) clearTimeout(room.botTimer);
    room.turnTimer = null;
    room.nextDealTimer = null;
    room.botTimer = null;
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
    // Les spectateurs reçoivent le même récit, amputé des mains : c'est la vue
    // qui décide de ce qu'ils ne voient pas, pas cette boucle.
    for (const watcher of room.spectators) {
      const game = room.game ? spectatorView(room.game) : null;
      this.emitter.toSocket(watcher.socketId, { room: view, game, events });
    }
  }

  private noticeAll(room: Room, message: string, tone: 'info' | 'error'): void {
    for (const player of room.players) {
      if (player.socketId) this.emitter.notice(player.socketId, message, tone);
    }
    for (const watcher of room.spectators) {
      this.emitter.notice(watcher.socketId, message, tone);
    }
  }

  private roomView(room: Room): RoomView {
    const players: PlayerInfo[] = room.players.map((player) => ({
      id: player.id,
      name: player.name,
      seat: player.seat,
      connected: player.isBot || player.standIn || player.socketId !== null,
      isHost: player.id === room.hostId,
      readyForNextDeal: player.ready,
      away: player.away,
      isBot: player.isBot,
      standIn: player.standIn,
    }));
    return {
      code: room.code,
      status: room.status,
      spectators: room.spectators.map((watcher) => ({ id: watcher.id, name: watcher.name })),
      maxSpectators: MAX_SPECTATORS,
      options: room.options,
      hostId: room.hostId,
      players,
      turnDeadline: room.turnDeadline,
      turnDurationMs: TURN_TIMEOUT_MS,
      nextDealDeadline: room.nextDealDeadline,
      pausedBy: room.pausedBy,
      pauseUntil: room.pauseUntil,
    };
  }

  private requireRoom(code: string): Room {
    const room = this.rooms.get(sanitizeCode(code));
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

  /** Renvoie `wanted` s'il ne double aucun autre joueur, sinon le nom actuel. */
  private availableName(room: Room, player: ServerPlayer, wanted: string): string {
    const taken = room.players.some(
      (candidate) => candidate !== player && candidate.name === wanted,
    );
    return taken ? player.name : wanted;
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
    this.dropPause(room);
    for (const player of room.players) this.endStandIn(player);
    this.rooms.delete(room.code);
  }

  private sweep(): void {
    const now = Date.now();
    for (const attempts of [this.creations, this.joins]) {
      for (const [origin, stamps] of attempts) {
        const recent = stamps.filter((at) => now - at < 60_000);
        if (recent.length === 0) attempts.delete(origin);
        else attempts.set(origin, recent);
      }
    }
    for (const room of [...this.rooms.values()]) {
      // On recalcule ici plutôt que de se fier au seul chemin de déconnexion :
      // une table peut se vider par des chemins moins évidents.
      const populated = room.players.some((player) => player.socketId !== null);
      if (populated) {
        room.emptySince = null;
      } else {
        room.emptySince ??= now;
        if (now - room.emptySince > EMPTY_ROOM_TTL_MS) this.destroy(room);
      }
    }
  }
}
