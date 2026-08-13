/**
 * Test de bout en bout : quatre clients Socket.IO créent une table, s'assoient,
 * lancent la partie et la jouent jusqu'à la victoire en ne s'appuyant que sur
 * les vues reçues du serveur.
 *
 * Aucun des quatre clients ne voit la main des autres : si le jeu peut aller au
 * bout dans ces conditions, c'est que la vue par joueur suffit à jouer.
 *
 * Usage : `npm run smoke -w @belotom/server` (serveur démarré sur :3001).
 */

import { io, type Socket } from 'socket.io-client';

import type { Ack, ClientToServerEvents, ServerToClientEvents, SyncPayload } from '@belotom/engine';

const URL = process.env.SMOKE_URL ?? 'http://localhost:3001';
/** Sur un hébergement en fonctions, le canal vit sous la route de la fonction. */
const PATH = process.env.SMOKE_PATH ?? '/socket.io';

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;

interface Seat {
  socket: Client;
  name: string;
  playerId: string;
  last: SyncPayload | null;
}

function connect(): Promise<Client> {
  const socket: Client = io(URL, { path: PATH, addTrailingSlash: false, transports: ['websocket'] });
  return new Promise((resolve, reject) => {
    socket.once('connect', () => resolve(socket));
    socket.once('connect_error', reject);
  });
}

function emit<E extends keyof ClientToServerEvents, T>(
  socket: Client,
  event: E,
  payload: Parameters<ClientToServerEvents[E]>[0],
): Promise<T> {
  return new Promise((resolve, reject) => {
    (socket.emit as (name: E, data: unknown, ack: (result: Ack<T>) => void) => void)(
      event,
      payload,
      (result) => (result.ok ? resolve(result.data) : reject(new Error(result.error))),
    );
  });
}

async function main(): Promise<void> {
  const names = ['Nord', 'Est', 'Sud', 'Ouest'];
  const seats: Seat[] = [];

  for (const [index, name] of names.entries()) {
    const socket = await connect();
    socket.on('sync', (payload) => {
      const seat = seats.find((candidate) => candidate.socket === socket);
      if (seat) seat.last = payload;
    });
    socket.on('notice', (payload) => console.log(`  · ${name} : ${payload.message}`));
    const seat: Seat = { socket, name, playerId: '', last: null };
    seats.push(seat);
    if (index === 0) {
      const result = await emit<'room:create', { code: string; playerId: string }>(socket, 'room:create', {
        name,
        options: { targetScore: 301, forcedJack: true },
      });
      seat.playerId = result.playerId;
      process.env.SMOKE_CODE = result.code;
      console.log(`Table ${result.code} créée`);
    } else {
      const result = await emit<'room:join', { code: string; playerId: string }>(socket, 'room:join', {
        code: process.env.SMOKE_CODE!,
        name,
      });
      seat.playerId = result.playerId;
    }
  }

  await emit(seats[0]!.socket, 'room:start', {});

  const deadline = Date.now() + 60_000;
  let moves = 0;
  while (Date.now() < deadline) {
    const finished = seats.find((seat) => seat.last?.game?.status === 'finished');
    if (finished) {
      const game = finished.last!.game!;
      console.log(
        `Partie terminée en ${game.dealNumber} donnes — scores ${game.scores[0]} / ${game.scores[1]}, équipe ${game.winner} gagne`,
      );
      seats.forEach((seat) => seat.socket.close());
      return;
    }

    const actor = seats.find((seat) => {
      const game = seat.last?.game;
      return game && game.deal.turn === game.seat && game.deal.phase !== 'over';
    });

    if (actor) {
      const game = actor.last!.game!;
      if (game.deal.phase === 'bidding') {
        // On prend dès qu'on a le valet d'atout ou trois cartes de la couleur.
        const suit = game.deal.turnedCard?.slice(-1);
        const strength = game.hand.filter((card) => card.endsWith(suit ?? '')).length;
        if (game.deal.round === 1 && strength >= 3) {
          await emit(actor.socket, 'game:bid', { action: 'take' });
        } else if (game.deal.round === 2) {
          await emit(actor.socket, 'game:bid', { action: 'pass' });
        } else {
          await emit(actor.socket, 'game:bid', { action: 'pass' });
        }
      } else {
        const card = game.playable[Math.floor(Math.random() * game.playable.length)]!;
        await emit(actor.socket, 'game:play', { card });
        moves += 1;
      }
      continue;
    }

    const waiting = seats.find((seat) => seat.last?.game?.deal.phase === 'over');
    if (waiting) {
      await Promise.all(seats.map((seat) => emit(seat.socket, 'game:ready', {})));
      continue;
    }

    await new Promise((resolve) => setTimeout(resolve, 20));
  }

  seats.forEach((seat) => seat.socket.close());
  throw new Error(`Partie non terminée après 60 s (${moves} cartes jouées)`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
