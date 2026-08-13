/** Point d'entrée du serveur : HTTP (client statique en production) + Socket.IO. */

import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { existsSync } from 'node:fs';

import express from 'express';
import { Server } from 'socket.io';

import type { ClientToServerEvents, ServerToClientEvents, Ack } from '@belotom/engine';

import { RoomError, RoomManager } from './rooms.js';

const PORT = Number(process.env.PORT ?? 3001);
const here = dirname(fileURLToPath(import.meta.url));
const clientDist = join(here, '..', '..', 'client', 'dist');

const app = express();
app.get('/health', (_request, response) => {
  response.json({ ok: true });
});

// En production le client buildé est servi par le même processus : une seule
// origine, donc pas de CORS et pas de configuration à dupliquer.
if (existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get(/.*/, (_request, response) => {
    response.sendFile(join(clientDist, 'index.html'));
  });
}

const httpServer = createServer(app);
const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
  cors: { origin: true },
  // Aucun message légitime ne dépasse quelques centaines d'octets : on refuse
  // les charges utiles hors normes avant même de les analyser.
  maxHttpBufferSize: 16 * 1024,
});

const manager = new RoomManager({
  toSocket: (socketId, payload) => {
    io.to(socketId).emit('sync', payload);
  },
  notice: (socketId, message, tone) => {
    io.to(socketId).emit('notice', { message, tone });
  },
});

/** Enveloppe commune : toute erreur métier revient au client via l'accusé. */
function handle<T>(ack: ((result: Ack<T>) => void) | undefined, run: () => T): void {
  try {
    const data = run();
    ack?.({ ok: true, data });
  } catch (error) {
    const message =
      error instanceof RoomError ? error.message : 'Une erreur inattendue est survenue';
    if (!(error instanceof RoomError)) console.error(error);
    ack?.({ ok: false, error: message });
  }
}

io.on('connection', (socket) => {
  socket.on('room:create', (payload, ack) => {
    handle(ack, () => manager.createRoom(socket.id, payload.name, payload.options));
  });

  socket.on('room:join', (payload, ack) => {
    handle(ack, () => manager.joinRoom(socket.id, payload.code, payload.name, payload.token));
  });

  socket.on('room:seat', (payload, ack) => {
    handle(ack, () => {
      manager.setSeat(socket.id, payload.seat);
      return null;
    });
  });

  socket.on('room:options', (payload, ack) => {
    handle(ack, () => {
      manager.setOptions(socket.id, payload.options);
      return null;
    });
  });

  socket.on('room:start', (_payload, ack) => {
    handle(ack, () => {
      manager.startGame(socket.id);
      return null;
    });
  });

  socket.on('room:rematch', (_payload, ack) => {
    handle(ack, () => {
      manager.rematch(socket.id);
      return null;
    });
  });

  socket.on('room:leave', (_payload, ack) => {
    handle(ack, () => {
      manager.leave(socket.id);
      return null;
    });
  });

  socket.on('game:bid', (payload, ack) => {
    handle(ack, () => {
      manager.bid(socket.id, payload.action, payload.suit);
      return null;
    });
  });

  socket.on('game:play', (payload, ack) => {
    handle(ack, () => {
      manager.play(socket.id, payload.card);
      return null;
    });
  });

  socket.on('game:ready', (_payload, ack) => {
    handle(ack, () => {
      manager.markReady(socket.id);
      return null;
    });
  });

  socket.on('disconnect', () => {
    manager.disconnect(socket.id);
  });
});

httpServer.listen(PORT, () => {
  console.log(`Belotom écoute sur http://localhost:${PORT}`);
});
