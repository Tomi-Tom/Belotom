/**
 * Un canal client sous Node, pour les scripts d'essai et les robots externes.
 *
 * Le `WebSocket` de `ws` n'a pas tout à fait la forme que le canal attend :
 * on l'habille, comme le fait le client dans le navigateur.
 */

import { WebSocket } from 'ws';

import { Channel, type SocketLike } from '@belotom/engine';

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

/** Un canal vers `url` (`ws://…/ws` ou `wss://…/ws`), qui se rouvre seul. */
export function openChannel(url: string): Channel {
  return new Channel(() => adapt(url));
}
