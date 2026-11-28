/**
 * La connexion au salon : un WebSocket natif, enveloppé par le canal du moteur
 * (accusés corrélés, délai de garde, reconnexion).
 *
 * Où il mène :
 *
 * - **en production**, vers le Worker Cloudflare — `VITE_CHANNEL_URL`, posée
 *   au build par `vercel.json` ;
 * - **en développement**, vers l'origine de la page : Vite relaie `/ws`
 *   jusqu'au salon local (`npm run dev`, port 3001).
 */

import {
  Channel,
  CHANNEL_PATH,
  type ClientToServerEvents,
  type SocketLike,
} from '@belotom/engine';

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
function channelUrl(): string {
  const configured = import.meta.env.VITE_CHANNEL_URL?.trim();
  const url = new URL(configured || globalThis.location.origin);
  url.protocol = url.protocol === 'https:' || url.protocol === 'wss:' ? 'wss:' : 'ws:';
  url.pathname = CHANNEL_PATH;
  return url.toString();
}

export const socket = new Channel(() => adapt(channelUrl()));

type Events = ClientToServerEvents;

/**
 * Émet un évènement et attend l'accusé du serveur ; rejette sur refus métier,
 * sur silence prolongé et sur coupure (voir `Channel.request`).
 */
export function request<E extends keyof Events, T>(
  event: E,
  payload: Parameters<Events[E]>[0],
): Promise<T> {
  return socket.request<T>(event, payload);
}
