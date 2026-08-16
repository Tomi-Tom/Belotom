/** Connexion Socket.IO typée, avec accusés de réception promisifiés. */

import { io, type ManagerOptions, type Socket, type SocketOptions } from 'socket.io-client';

import {
  Channel,
  CHANNEL_PATH,
  type Ack,
  type ChannelEvents,
  type ClientToServerEvents,
  type ServerToClientEvents,
  type SocketLike,
} from '@belotom/engine';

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

/**
 * L'adresse du canal WebSocket natif, s'il doit remplacer Socket.IO.
 *
 * C'est la sortie des deux maux mesurés en production, et pour la même raison :
 * le canal pointe vers un Durable Object, qui est **unique** — donc toutes les
 * tables au même endroit — et **sans invocation** — donc aucune connexion
 * bornée dans le temps.
 *
 * Vide, rien ne change : on reste sur Socket.IO.
 */
const channelUrl = (import.meta.env.VITE_CHANNEL_URL ?? '') as string;

/** Ce dont l'application a besoin, et que les deux transports savent offrir. */
export interface GameConnection {
  readonly connected: boolean;
  on: <E extends keyof ChannelEvents>(event: E, handler: ChannelEvents[E]) => void;
  off: <E extends keyof ChannelEvents>(event: E, handler: ChannelEvents[E]) => void;
  /**
   * Coupure et réouverture volontaires.
   *
   * L'application s'en sert pour forcer une reprise propre. Avec Socket.IO
   * c'était surtout un moyen de retomber sur un autre processus ; derrière un
   * Durable Object il n'y en a qu'un, et le geste redevient ce qu'il prétend
   * être — une reconnexion.
   */
  disconnect: () => void;
  connect: () => void;
}

/**
 * Adapte le `WebSocket` du navigateur à ce que le canal attend.
 *
 * Les signatures ne coïncident pas tout à fait — le navigateur passe un
 * évènement là où le canal n'attend rien — et la charge utile n'arrive pas
 * toujours en texte.
 */
function adapt(url: string): SocketLike {
  const raw = new WebSocket(url);
  const like: SocketLike = {
    send: (data) => {
      raw.send(data);
    },
    close: () => {
      raw.close();
    },
    onopen: null,
    onclose: null,
    onmessage: null,
    onerror: null,
  };
  raw.onopen = () => like.onopen?.();
  raw.onclose = () => like.onclose?.();
  raw.onerror = () => like.onerror?.();
  raw.onmessage = (event: MessageEvent) => {
    like.onmessage?.({ data: String(event.data) });
  };
  return like;
}

/** Le navigateur exige un schéma WebSocket : `https` devient `wss`. */
function absolute(base: string): string {
  const url = new URL(base);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  url.pathname = CHANNEL_PATH;
  return url.toString();
}

const native = channelUrl === '' ? null : new Channel(() => adapt(absolute(channelUrl)));

const legacy: BelotomSocket | null =
  native === null ? (serverUrl === '' ? io(options) : io(serverUrl, options)) : null;

export const socket: GameConnection = (native ?? legacy) as unknown as GameConnection;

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
  if (native !== null) return native.request<T>(event as string, payload);

  const io_ = legacy as BelotomSocket;
  return new Promise((resolve, reject) => {
    if (!io_.connected) {
      reject(new Error('Connexion perdue — on se reconnecte'));
      return;
    }

    let settled = false;
    const timer = setTimeout(() => {
      settled = true;
      reject(new Error('Le serveur ne répond pas'));
    }, ACK_TIMEOUT_MS);

    (io_.emit.bind(io_) as (name: E, data: unknown, ack: (result: Ack<T>) => void) => void)(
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
