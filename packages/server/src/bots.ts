/**
 * Robots externes, pour éprouver le chemin réseau.
 *
 * Le jeu sait désormais installer des robots lui-même depuis le salon : ce
 * script sert surtout à charger une table déployée depuis l'extérieur, avec de
 * vraies connexions Socket.IO. Il rejoue la même logique de décision que les
 * robots internes, pour ne pas entretenir deux cerveaux.
 *
 * Usage : `npm run bots -w @belotom/server -- ABCD [nombre]`
 */

import { io, type Socket } from 'socket.io-client';

import {
  chooseBid,
  chooseCard,
  displayHold,
  thinkingDelay,
  type Ack,
  type ClientToServerEvents,
  type ServerToClientEvents,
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
    // Comme les robots du serveur : on décide l'enchère d'abord, pour que le
    // temps de réflexion lui corresponde, et on attend que le tapis soit lisible.
    const bid = game.deal.phase === 'bidding' ? chooseBid(game) : null;
    const kind = bid ? bid.action : game.playable.length <= 1 ? 'forced' : 'play';
    setTimeout(() => {
      const action = bid
        ? emit(socket, 'game:bid', bid)
        : emit(socket, 'game:play', { card: chooseCard(game) });
      void action.catch((error: Error) => console.error(`${name} : ${error.message}`));
      acting = false;
    }, displayHold(payload.events) + thinkingDelay(Math.random, kind));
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
