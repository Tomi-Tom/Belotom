/**
 * Le concentrateur : identités de connexion et aiguillage, sans Socket.IO.
 *
 * Belotom a mesuré en production ce que l'hébergement en fonctions lui coûte —
 * vingt-quatre connexions réparties sur seize processus, et des tables
 * invisibles d'un processus à l'autre — en plus de la coupure imposée à toute
 * connexion au bout de la durée maximale d'une invocation.
 *
 * Ce fichier est la moitié serveur de la sortie : il ne connaît que `send` et
 * `close`, donc il tourne aussi bien derrière un serveur Node que dans un
 * Durable Object, où toutes les tables vivent au même endroit et où aucune
 * connexion n'est bornée dans le temps.
 *
 * Rien ici ne connaît la belote : on route.
 */

import { randomUUID } from 'node:crypto';

import { decodeClientFrame, encodeFrame, type Ack, type ServerFrame } from '@belotom/engine';

import { RoomError, sanitizeCode, sanitizeName, type Emitter, type RoomManager } from './rooms.js';

/** Ce que le concentrateur attend d'une connexion, et rien de plus. */
export interface HubSocket {
  send: (data: string) => void;
  close: () => void;
}

export interface HubSession {
  id: string;
  receive: (raw: unknown) => void;
  close: () => void;
}

type Handler = (context: {
  manager: RoomManager;
  id: string;
  origin: string;
  payload: Record<string, unknown>;
}) => unknown;

/**
 * La table d'aiguillage.
 *
 * Un nom absent d'ici est refusé : c'est la seule liste qui fait foi, et elle
 * reprend exactement les seize évènements que le serveur Socket.IO acceptait.
 */
const HANDLERS: Record<string, Handler> = {
  // `name` et `code` sont validés ici plutôt que castés : le gestionnaire les
  // revalide de toute façon, mais un refus à la frontière donne un message
  // juste au lieu d'un type mensonger.
  'room:create': ({ manager, id, origin, payload }) =>
    manager.createRoom(id, sanitizeName(payload.name), payload.options as never, origin),
  'room:join': ({ manager, id, origin, payload }) =>
    manager.joinRoom(
      id,
      sanitizeCode(payload.code),
      sanitizeName(payload.name),
      typeof payload.token === 'string' ? payload.token : undefined,
      origin,
    ),
  'room:seat': ({ manager, id, payload }) => {
    manager.setSeat(id, payload.seat as never);
    return null;
  },
  'room:take-seat': ({ manager, id, payload }) => manager.takeSeat(id, payload.seat as never),
  'room:shuffle': ({ manager, id }) => {
    manager.shuffleSeats(id);
    return null;
  },
  'room:add-bot': ({ manager, id, payload }) => {
    manager.addBot(id, payload.seat as never);
    return null;
  },
  'room:remove-bot': ({ manager, id, payload }) => {
    manager.removeBot(id, payload.seat as never);
    return null;
  },
  'room:options': ({ manager, id, payload }) => {
    manager.setOptions(id, payload.options as never);
    return null;
  },
  'room:start': ({ manager, id }) => {
    manager.startGame(id);
    return null;
  },
  'room:rematch': ({ manager, id }) => {
    manager.rematch(id);
    return null;
  },
  'room:leave': ({ manager, id }) => {
    manager.leave(id);
    return null;
  },
  'room:away': ({ manager, id, payload }) => {
    manager.setAway(id, Boolean(payload.away));
    return null;
  },
  'game:bid': ({ manager, id, payload }) => {
    manager.bid(id, payload.action as never, payload.suit as never);
    return null;
  },
  'game:play': ({ manager, id, payload }) => {
    manager.play(id, payload.card as never);
    return null;
  },
  'game:ready': ({ manager, id }) => {
    manager.markReady(id);
    return null;
  },
  /**
   * Le diagnostic qui a servi à mesurer l'éparpillement.
   *
   * Dans un Durable Object la réponse est toujours la même, et c'est
   * exactement ce qu'on cherchait à obtenir : une seule instance, partagée par
   * tout le monde. On garde l'évènement pour pouvoir le vérifier depuis le jeu.
   */
  'debug:instance': ({ manager }) => ({
    instance: 'durable-object',
    rooms: manager.size(),
  }),
};

export class Hub implements Emitter {
  private manager: RoomManager | null = null;
  private readonly sockets = new Map<string, HubSocket>();
  private readonly origins = new Map<string, string>();

  /** En deux temps : le gestionnaire a besoin de l'émetteur, et réciproquement. */
  serve(manager: RoomManager): void {
    this.manager = manager;
  }

  attach(socket: HubSocket, origin: string): HubSession {
    const id = randomUUID();
    this.sockets.set(id, socket);
    this.origins.set(id, origin);
    return {
      id,
      receive: (raw) => {
        this.receive(id, raw);
      },
      close: () => {
        this.detach(id);
      },
    };
  }

  // ── émission, telle que le gestionnaire l'attend ───────────────────────

  toSocket(socketId: string, payload: unknown): void {
    this.push(socketId, { t: 'ev', e: 'sync', d: payload });
  }

  notice(socketId: string, message: string, tone: 'info' | 'error'): void {
    this.push(socketId, { t: 'ev', e: 'notice', d: { message, tone } });
  }

  private push(socketId: string, frame: ServerFrame): void {
    // Une connexion déjà partie n'est pas une erreur : le gestionnaire diffuse
    // à tous les sièges, et l'un d'eux vient peut-être de se fermer.
    this.sockets.get(socketId)?.send(encodeFrame(frame));
  }

  // ── réception ──────────────────────────────────────────────────────────

  private receive(id: string, raw: unknown): void {
    const frame = decodeClientFrame(raw);
    // Un cadre illisible est ignoré : couper la connexion pour un octet de
    // travers ferait boucler un client déjà en peine.
    if (!frame) return;
    this.push(id, { t: 'ack', id: frame.id, r: this.run(id, frame.e, frame.d) });
  }

  private run(id: string, event: string, data: unknown): Ack<unknown> {
    const manager = this.manager;
    if (!manager) return { ok: false, error: 'Le serveur n’est pas prêt' };

    const handler = HANDLERS[event];
    if (!handler) return { ok: false, error: 'Demande inconnue' };

    try {
      const payload =
        typeof data === 'object' && data !== null && !Array.isArray(data)
          ? (data as Record<string, unknown>)
          : {};
      return { ok: true, data: handler({ manager, id, origin: this.origins.get(id) ?? '', payload }) };
    } catch (error) {
      if (error instanceof RoomError) return { ok: false, error: error.message };
      console.error('Demande en échec', event, error);
      return { ok: false, error: 'Une erreur inattendue est survenue' };
    }
  }

  private detach(id: string): void {
    this.sockets.delete(id);
    this.origins.delete(id);
    // Prévenu en dernier : il va diffuser aux sièges restants, et cette
    // connexion ne doit plus en faire partie.
    this.manager?.disconnect(id);
  }
}
