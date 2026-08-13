/**
 * Robots de développement.
 *
 * Tester une table de belote demande quatre humains. Ce script en fournit
 * trois : ils rejoignent une table existante, prennent quand leur main le
 * justifie et jouent avec une heuristique simple mais crédible.
 *
 * Usage : `npm run bots -w @belotom/server -- ABCD [nombre]`
 */

import { io, type Socket } from 'socket.io-client';

import {
  masterIndex,
  partnerOf,
  pointsOf,
  strengthOf,
  suitOf,
  SUITS,
  type Ack,
  type Card,
  type ClientToServerEvents,
  type GameView,
  type ServerToClientEvents,
  type Suit,
  type SyncPayload,
} from '@belotom/engine';

const URL = process.env.BOTS_URL ?? 'http://localhost:3001';
/** Sur un hébergement en fonctions, le canal vit sous la route de la fonction. */
const PATH = process.env.BOTS_PATH ?? '/socket.io';
const NAMES = ['Robert', 'Ginette', 'Marcel', 'Odette'];

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;

function emit<T>(socket: Client, event: keyof ClientToServerEvents, payload: unknown): Promise<T> {
  return new Promise((resolve, reject) => {
    (socket.emit as (name: string, data: unknown, ack: (result: Ack<T>) => void) => void)(
      event,
      payload,
      (result) => (result.ok ? resolve(result.data) : reject(new Error(result.error))),
    );
  });
}

/** Force d'une main si `suit` devenait l'atout, en points bruts d'honneurs. */
function trumpStrength(hand: readonly Card[], suit: Suit): number {
  return hand
    .filter((card) => suitOf(card) === suit)
    .reduce((total, card) => total + pointsOf(card, suit), 0);
}

function chooseBid(game: GameView): { action: 'take' | 'pass'; suit?: Suit } {
  const turned = game.deal.turnedCard;
  if (!turned) return { action: 'pass' };
  const turnedSuit = suitOf(turned);

  if (game.deal.round === 1) {
    // On compte la retourne : elle rejoindra la main du preneur.
    const strength = trumpStrength([...game.hand, turned], turnedSuit);
    return strength >= 30 ? { action: 'take' } : { action: 'pass' };
  }

  let best: { suit: Suit; strength: number } | null = null;
  for (const suit of SUITS) {
    if (suit === turnedSuit) continue;
    const strength = trumpStrength(game.hand, suit);
    if (!best || strength > best.strength) best = { suit, strength };
  }
  return best && best.strength >= 28 ? { action: 'take', suit: best.suit } : { action: 'pass' };
}

function chooseCard(game: GameView): Card {
  const { deal, playable } = game;
  const trump = deal.trump!;
  if (playable.length === 1) return playable[0]!;

  const value = (card: Card) => pointsOf(card, trump);
  const strength = (card: Card) => strengthOf(card, trump);

  if (deal.trick.length === 0) {
    // À l'entame, on sort ses cartes sûres : as et dix hors atout.
    const safe = playable.filter((card) => suitOf(card) !== trump && value(card) >= 10);
    if (safe.length > 0) return safe.sort((a, b) => value(b) - value(a))[0]!;
    return playable.sort((a, b) => strength(a) - strength(b))[0]!;
  }

  const master = deal.trick[masterIndex(deal.trick, trump)]!;
  const partnerMaster = master.seat === partnerOf(game.seat);
  const pot = deal.trick.reduce((total, played) => total + value(played.card), 0);

  if (partnerMaster) {
    // Le partenaire tient le pli : on lui donne des points sans se démunir.
    const gifts = playable.filter((card) => suitOf(card) !== trump);
    const pool = gifts.length > 0 ? gifts : playable;
    return pool.sort((a, b) => value(b) - value(a))[0]!;
  }

  const winning = playable.filter((card) => beats(card, master.card, deal.trick[0]!.card, trump));
  if (winning.length > 0 && (pot >= 10 || winning.length === playable.length)) {
    return winning.sort((a, b) => strength(a) - strength(b))[0]!;
  }
  return playable.sort((a, b) => value(a) - value(b) || strength(a) - strength(b))[0]!;
}

function beats(card: Card, master: Card, led: Card, trump: Suit): boolean {
  const cardIsTrump = suitOf(card) === trump;
  const masterIsTrump = suitOf(master) === trump;
  if (cardIsTrump && !masterIsTrump) return true;
  if (!cardIsTrump && masterIsTrump) return false;
  if (!cardIsTrump && suitOf(card) !== suitOf(led)) return false;
  return strengthOf(card, trump) > strengthOf(master, trump);
}

async function spawn(code: string, name: string): Promise<void> {
  const socket: Client = io(URL, { path: PATH, addTrailingSlash: false, transports: ['websocket'] });
  await new Promise((resolve, reject) => {
    socket.once('connect', () => resolve(null));
    socket.once('connect_error', reject);
  });
  await emit(socket, 'room:join', { code, name });
  console.log(`${name} a rejoint la table ${code}`);

  let acting = false;
  socket.on('sync', (payload: SyncPayload) => {
    const game = payload.game;
    if (!game || acting) return;

    if (game.deal.phase === 'over' && payload.room.status === 'playing') {
      acting = true;
      setTimeout(() => {
        void emit(socket, 'game:ready', {}).catch(() => undefined);
        acting = false;
      }, 1500);
      return;
    }
    if (game.deal.turn !== game.seat || game.deal.phase === 'over') return;

    acting = true;
    const think = 700 + Math.random() * 900;
    setTimeout(() => {
      const action =
        game.deal.phase === 'bidding'
          ? emit(socket, 'game:bid', chooseBid(game))
          : emit(socket, 'game:play', { card: chooseCard(game) });
      void action.catch((error: Error) => console.error(`${name} : ${error.message}`));
      acting = false;
    }, think);
  });

  socket.on('notice', (payload) => console.log(`${name} · ${payload.message}`));
}

async function main(): Promise<void> {
  const code = process.argv[2];
  if (!code) {
    console.error('Usage : npm run bots -w @belotom/server -- CODE [nombre]');
    process.exit(1);
  }
  const count = Number(process.argv[3] ?? 3);
  for (let index = 0; index < count; index += 1) {
    await spawn(code.toUpperCase(), NAMES[index % NAMES.length]!);
  }
}

void main();
