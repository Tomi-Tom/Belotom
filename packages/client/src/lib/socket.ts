/** Connexion Socket.IO typée, avec accusés de réception promisifiés. */

import { io, type ManagerOptions, type Socket, type SocketOptions } from 'socket.io-client';

import type { Ack, ClientToServerEvents, ServerToClientEvents } from '@belotom/engine';

export type BelotomSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

/**
 * Chemin du canal temps réel.
 *
 * En développement, Vite relaie `/socket.io` vers le serveur local. Le chemin
 * est configurable par `VITE_SOCKET_PATH` pour les hébergements en fonctions,
 * où le canal vit sous la route de la fonction (`/api/socket`).
 */
const path = import.meta.env.VITE_SOCKET_PATH ?? '/socket.io';

/**
 * Où joindre le serveur temps réel.
 *
 * Vide, c'est l'origine de la page — le cas du développement, et celui d'un
 * hébergement où le même processus sert tout.
 *
 * Renseigné, c'est un serveur ailleurs, et c'est le sens de l'histoire. Une
 * table de belote est un état partagé qui doit vivre au même endroit pour les
 * quatre joueurs : hébergé en fonctions, chaque connexion peut démarrer son
 * propre processus, avec ses propres tables en mémoire. Mesuré en production :
 * vingt-quatre connexions simultanées ont donné seize processus, et une table
 * créée sur l'un était introuvable depuis l'autre. La même architecture coupe
 * en plus toutes les connexions au bout de la durée maximale d'une invocation.
 */
const serverUrl = import.meta.env.VITE_SERVER_URL ?? '';

// Sans barre finale, l'adresse reste exactement celle de la route hébergée ;
// et `websocket` seul, car le repli en long-polling ne survit pas à un
// hébergement sans état partagé entre requêtes.
const options: Partial<ManagerOptions & SocketOptions> = {
  path,
  addTrailingSlash: false,
  autoConnect: true,
  transports: ['websocket'],
  /**
   * La reconnexion doit être rapide et obstinée.
   *
   * Par défaut, Socket.IO attend une seconde puis double à chaque essai. Sur
   * une coupure qui n'est pas de notre fait — la plateforme qui recycle une
   * connexion — cette attente se voit : la table se fige alors que le serveur
   * est parfaitement disponible. On repart donc tout de suite, et l'écart reste
   * borné à trois secondes.
   */
  reconnectionDelay: 250,
  reconnectionDelayMax: 3_000,
  randomizationFactor: 0.3,
};

export const socket: BelotomSocket = serverUrl === '' ? io(options) : io(serverUrl, options);

type Events = ClientToServerEvents;

/** Au-delà, on considère que le serveur ne répondra pas. */
const ACK_TIMEOUT_MS = 8_000;

/**
 * Émet un événement et attend l'accusé du serveur ; rejette sur refus métier.
 * Un accusé qui n'arrive jamais (serveur arrêté, réseau coupé) doit aussi
 * rejeter, sinon un bouton reste bloqué sans que rien ne l'explique.
 *
 * Deux précautions valent d'être dites, et elles viennent du même défaut.
 *
 * **On n'émet pas sur un socket fermé.** Socket.IO ne jette pas dans ce cas :
 * il met le paquet en file et le rejoue à la reconnexion. Or la promesse, elle,
 * a déjà été rejetée par le délai d'attente — le joueur a vu « le serveur ne
 * répond pas », a recliqué, et sa carte partait deux fois. On refuse donc tout
 * de suite, avec un message qui dit la vérité.
 *
 * **Le rejet coupe l'accusé.** Passé le délai, la réponse tardive ne doit plus
 * rien résoudre : sans ce garde, une promesse déjà rejetée pouvait voir son
 * `resolve` appelé après coup, et l'interface repartait sur un état périmé.
 */
export function request<E extends keyof Events, T>(
  event: E,
  payload: Parameters<Events[E]>[0],
): Promise<T> {
  return new Promise((resolve, reject) => {
    if (!socket.connected) {
      reject(new Error('Connexion perdue — on se reconnecte'));
      return;
    }

    let settled = false;
    const timer = setTimeout(() => {
      settled = true;
      reject(new Error('Le serveur ne répond pas'));
    }, ACK_TIMEOUT_MS);

    (socket.emit as (name: E, data: unknown, ack: (result: Ack<T>) => void) => void)(
      event,
      payload,
      (result) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (result.ok) resolve(result.data);
        else reject(new Error(result.error));
      },
    );
  });
}
