/** Connexion Socket.IO typée, avec accusés de réception promisifiés. */

import { io, type Socket } from 'socket.io-client';

import type { Ack, ClientToServerEvents, ServerToClientEvents } from '@belotom/engine';

export type BelotomSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

/**
 * Chemin du canal temps réel.
 *
 * En développement, Vite relaie `/socket.io` vers le serveur local. En
 * production, la même origine sert le client ; le chemin est configurable par
 * `VITE_SOCKET_PATH` pour les hébergements en fonctions, où le canal vit sous
 * la route de la fonction (`/api/socket/socket.io`).
 */
const path = import.meta.env.VITE_SOCKET_PATH ?? '/socket.io';

// Sans barre finale, l'adresse reste exactement celle de la route hébergée ;
// et `websocket` seul, car le repli en long-polling ne survit pas à un
// hébergement sans état partagé entre requêtes.
export const socket: BelotomSocket = io({
  path,
  addTrailingSlash: false,
  autoConnect: true,
  transports: ['websocket'],
});

type Events = ClientToServerEvents;

/** Au-delà, on considère que le serveur ne répondra pas. */
const ACK_TIMEOUT_MS = 8_000;

/**
 * Émet un événement et attend l'accusé du serveur ; rejette sur refus métier.
 * Un accusé qui n'arrive jamais (serveur arrêté, réseau coupé) doit aussi
 * rejeter, sinon un bouton reste bloqué sans que rien ne l'explique.
 */
export function request<E extends keyof Events, T>(
  event: E,
  payload: Parameters<Events[E]>[0],
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error('Le serveur ne répond pas')),
      ACK_TIMEOUT_MS,
    );
    (socket.emit as (name: E, data: unknown, ack: (result: Ack<T>) => void) => void)(
      event,
      payload,
      (result) => {
        clearTimeout(timer);
        if (result.ok) resolve(result.data);
        else reject(new Error(result.error));
      },
    );
  });
}
