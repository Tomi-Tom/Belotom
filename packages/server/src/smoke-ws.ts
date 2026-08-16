/**
 * Le même scénario de bout en bout, mais sur le canal natif.
 *
 * Quatre clients créent une table, s'assoient, lancent la partie et la jouent
 * jusqu'à la victoire en ne s'appuyant que sur les vues reçues du serveur.
 * Aucun ne voit la main des autres : si la partie va au bout dans ces
 * conditions, c'est que le filtrage par siège traverse le nouveau transport
 * aussi fidèlement que l'ancien.
 *
 * Sans adresse, il monte le serveur Node local ; avec, il éprouve un serveur
 * déjà debout — un Durable Object local ou déployé :
 *
 *     BELOTOM_CHANNEL_URL=wss://… npx tsx packages/server/src/smoke-ws.ts
 */

import { WebSocket } from 'ws';

import { Channel, CHANNEL_PATH, type SocketLike, type SyncPayload } from '@belotom/engine';

import { createBelotomServer } from './app.js';

interface Seat {
  channel: Channel;
  name: string;
  playerId: string;
  last: SyncPayload | null;
}

function adapt(url: string): SocketLike {
  const socket = new WebSocket(url);
  const like: SocketLike = {
    send: (data) => socket.send(data),
    close: () => socket.close(),
    onopen: null,
    onclose: null,
    onmessage: null,
    onerror: null,
  };
  socket.onopen = () => like.onopen?.();
  socket.onclose = () => like.onclose?.();
  socket.onerror = () => like.onerror?.();
  socket.onmessage = (event: { data: unknown }) => {
    like.onmessage?.({ data: String(event.data) });
  };
  return like;
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function opened(channel: Channel): Promise<void> {
  while (!channel.connected) await wait(25);
}

async function main(): Promise<void> {
  const external = process.env.BELOTOM_CHANNEL_URL;
  let server: ReturnType<typeof createBelotomServer> | null = null;
  let url: string;

  if (external !== undefined && external.length > 0) {
    url = external;
  } else {
    process.env.BELOTOM_NATIVE_CHANNEL = '1';
    server = createBelotomServer();
    await new Promise<void>((resolve) => server?.listen(0, resolve));
    const address = server.address();
    if (address === null || typeof address === 'string') throw new Error('port introuvable');
    url = `ws://127.0.0.1:${String(address.port)}${CHANNEL_PATH}`;
  }
  console.log(`Serveur visé : ${url}`);

  const names = ['Nord', 'Est', 'Sud', 'Ouest'];
  const seats: Seat[] = [];
  let code = '';

  for (const [index, name] of names.entries()) {
    const channel = new Channel(() => adapt(url));
    await opened(channel);
    const seat: Seat = { channel, name, playerId: '', last: null };
    channel.on('sync', (payload) => {
      seat.last = payload;
    });
    seats.push(seat);

    if (index === 0) {
      const result = await channel.request<{ code: string; playerId: string }>('room:create', {
        name,
        options: { targetScore: 301, forcedJack: true },
      });
      seat.playerId = result.playerId;
      code = result.code;
      console.log(`Table ${code} créée`);
    } else {
      const result = await channel.request<{ code: string; playerId: string }>('room:join', {
        code,
        name,
      });
      seat.playerId = result.playerId;
    }
  }

  await seats[0]?.channel.request('room:start', {});

  const budget = external === undefined ? 60_000 : 300_000;
  const deadline = Date.now() + budget;
  let moves = 0;

  while (Date.now() < deadline) {
    const finished = seats.find((seat) => seat.last?.game?.status === 'finished');
    if (finished?.last?.game) {
      const game = finished.last.game;
      console.log(
        `Partie terminée en ${String(game.dealNumber)} donnes — scores ${String(game.scores[0])} / ${String(game.scores[1])}, équipe ${String(game.winner)} gagne`,
      );
      console.log(`  ${String(moves)} cartes jouées`);
      for (const seat of seats) seat.channel.close();
      server?.close();
      console.log('Tout est vert.');
      process.exit(0);
    }

    const actor = seats.find((seat) => {
      const game = seat.last?.game;
      return game && game.deal.turn === game.seat && game.deal.phase !== 'over';
    });

    if (actor?.last?.game) {
      const game = actor.last.game;
      if (game.deal.phase === 'bidding') {
        // On prend dès qu'on a trois cartes de la couleur retournée.
        const suit = game.deal.turnedCard?.slice(-1);
        const strength = game.hand.filter((card) => card.endsWith(suit ?? '')).length;
        const take = game.deal.round === 1 && strength >= 3;
        await actor.channel.request('game:bid', { action: take ? 'take' : 'pass' });
      } else {
        const card = game.playable[Math.floor(Math.random() * game.playable.length)];
        if (card !== undefined) {
          await actor.channel.request('game:play', { card });
          moves += 1;
        }
      }
      continue;
    }

    const waiting = seats.find((seat) => seat.last?.game?.deal.phase === 'over');
    if (waiting) {
      await Promise.all(seats.map((seat) => seat.channel.request('game:ready', {})));
      continue;
    }

    await wait(20);
  }

  for (const seat of seats) seat.channel.close();
  server?.close();
  throw new Error(`Partie non terminée (${String(moves)} cartes jouées)`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
