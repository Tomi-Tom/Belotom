/**
 * Assemblage du serveur : HTTP (client statique le cas échéant) + Socket.IO.
 *
 * Rien n'écoute ici. `index.ts` ouvre un port pour le développement et pour un
 * hébergement classique ; `api/socket.ts` exporte le même serveur pour une
 * plateforme qui gère elle-même l'écoute.
 */

import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { createServer, type Server as HttpServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import express from 'express';
import { Server } from 'socket.io';

import type { Ack, ClientToServerEvents, ServerToClientEvents } from '@belotom/engine';

import { RoomError, RoomManager } from './rooms.js';
import { Hub } from './hub.js';
import { mountChannel } from './ws-node.js';

const here = dirname(fileURLToPath(import.meta.url));
const clientDist = join(here, '..', '..', 'client', 'dist');

/**
 * Chemin du canal Socket.IO.
 *
 * Hébergé en fonctions, le serveur ne reçoit que les requêtes adressées à sa
 * propre route : le canal doit donc y vivre. Ailleurs, il garde l'emplacement
 * habituel. `api/socket.ts` fixe le nom de la route, les deux doivent rester
 * cohérents.
 */
export const SOCKET_PATH = process.env.VERCEL ? '/api/socket' : '/socket.io';

/**
 * Empreinte de ce processus, tirée une fois au chargement du module.
 *
 * Elle sert à répondre à une question qu'on ne peut pas poser autrement : est-ce
 * que deux requêtes successives tombent sur le même processus ? Un hébergement
 * en fonctions peut en démarrer plusieurs, et l'état des tables vit en mémoire.
 * Sans ce repère, un joueur qui « ne trouve pas la table » et un joueur
 * « déconnecté sans raison » ressemblent à deux bugs différents, alors que
 * c'est le même.
 */
const INSTANCE_ID = randomUUID().slice(0, 8);
const BOOTED_AT = Date.now();

export function createBelotomServer(): HttpServer {
  const app = express();
  // La route est posée avant que `io` et `manager` n'existent, parce qu'Express
  // veut le catch-all en dernier. On passe donc par une sonde remplaçable.
  let probe: () => { sockets: number; rooms: number } = () => ({ sockets: 0, rooms: 0 });

  // Deux chemins pour la même sonde : en hébergement classique la racine
  // suffit, en fonctions seule la route de la fonction est acheminée jusqu'ici.
  app.get(['/health', '/api/socket/health'], (_request, response) => {
    response.json({
      ok: true,
      instance: INSTANCE_ID,
      uptimeSec: Math.round((Date.now() - BOOTED_AT) / 1000),
      ...probe(),
    });
  });

  // Quand le client buildé est là, le même processus le sert : une seule
  // origine, donc pas de CORS ni de configuration à dupliquer. Sur une
  // plateforme qui sert les fichiers statiques elle-même, ce bloc est inerte.
  if (existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get(/.*/, (_request, response) => {
      response.sendFile(join(clientDist, 'index.html'));
    });
  }

  const httpServer = createServer(app);
  const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
    path: SOCKET_PATH,
    addTrailingSlash: false,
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

  probe = () => ({ sockets: io.engine.clientsCount, rooms: manager.size() });

  // Le canal natif, à côté de Socket.IO et non à sa place, et **éteint par
  // défaut**.
  //
  // Les deux transports ont chacun leur gestionnaire et donc leurs tables :
  // une table ouverte sur l'un est invisible depuis l'autre. Tant que la
  // bascule n'est pas faite, on n'ouvre le canal natif que sur demande
  // explicite — ce que font les essais, et rien d'autre.
  if (process.env.BELOTOM_NATIVE_CHANNEL === '1') {
    const hub = new Hub();
    hub.serve(new RoomManager(hub));
    mountChannel(httpServer, hub);
  }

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

  /**
   * Ce qui identifie durablement l'auteur d'une requête. Derrière un proxy,
   * l'adresse du socket est celle du proxy : c'est l'en-tête de transfert qui
   * porte le client. Sert uniquement à brider les rafales.
   */
  function originOf(socket: { id: string; handshake: { address: string; headers: Record<string, unknown> } }): string {
    const forwarded = socket.handshake.headers['x-forwarded-for'];
    const first = Array.isArray(forwarded) ? forwarded[0] : forwarded;
    if (typeof first === 'string' && first.length > 0) return first.split(',')[0]!.trim();
    return socket.handshake.address || socket.id;
  }

  io.on('connection', (socket) => {
    socket.on('room:create', (payload, ack) => {
      handle(ack, () =>
        manager.createRoom(socket.id, payload.name, payload.options, originOf(socket)),
      );
    });

    socket.on('room:join', (payload, ack) => {
      handle(ack, () =>
        manager.joinRoom(socket.id, payload.code, payload.name, payload.token, originOf(socket)),
      );
    });

    socket.on('room:seat', (payload, ack) => {
      handle(ack, () => {
        manager.setSeat(socket.id, payload.seat);
        return null;
      });
    });

    socket.on('debug:instance', (_payload, ack) => {
      handle(ack, () => ({
        instance: INSTANCE_ID,
        uptimeSec: Math.round((Date.now() - BOOTED_AT) / 1000),
        ...probe(),
      }));
    });

    socket.on('room:take-seat', (payload, ack) => {
      handle(ack, () => manager.takeSeat(socket.id, payload.seat));
    });

    socket.on('room:shuffle', (_payload, ack) => {
      handle(ack, () => {
        manager.shuffleSeats(socket.id);
        return null;
      });
    });

    socket.on('room:add-bot', (payload, ack) => {
      handle(ack, () => {
        manager.addBot(socket.id, payload.seat);
        return null;
      });
    });

    socket.on('room:remove-bot', (payload, ack) => {
      handle(ack, () => {
        manager.removeBot(socket.id, payload.seat);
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

    socket.on('room:away', (payload, ack) => {
      handle(ack, () => {
        manager.setAway(socket.id, payload.away);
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

  return httpServer;
}
