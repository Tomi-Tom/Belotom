/** Connexion Socket.IO typée, avec accusés de réception promisifiés. */

import { io, type Socket } from 'socket.io-client';

import type { Ack, ClientToServerEvents, ServerToClientEvents } from '@belotom/engine';

export type BelotomSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

// En développement, Vite relaie /socket.io vers le serveur ; en production le
// client est servi par ce même serveur. Dans les deux cas, l'origine courante
// est la bonne cible.
export const socket: BelotomSocket = io({ autoConnect: true, transports: ['websocket', 'polling'] });

type Events = ClientToServerEvents;

/** Émet un événement et attend l'accusé du serveur ; rejette sur refus métier. */
export function request<E extends keyof Events, T>(
  event: E,
  payload: Parameters<Events[E]>[0],
): Promise<T> {
  return new Promise((resolve, reject) => {
    (socket.emit as (name: E, data: unknown, ack: (result: Ack<T>) => void) => void)(
      event,
      payload,
      (result) => {
        if (result.ok) resolve(result.data);
        else reject(new Error(result.error));
      },
    );
  });
}
