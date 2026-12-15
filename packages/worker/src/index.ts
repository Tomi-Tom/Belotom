/**
 * Belotom dans un Durable Object.
 *
 * Deux maux, une seule cause. Le client de ce jeu documente déjà la mesure
 * faite en production : **vingt-quatre connexions simultanées réparties sur
 * seize processus**, et une table créée sur l'un introuvable depuis l'autre. Le
 * même hébergement coupe par ailleurs toute connexion au bout de la durée
 * maximale d'une invocation.
 *
 * Un Durable Object répond aux deux d'un coup, et pour la même raison : il est
 * **unique et durable**. Toutes les connexions du monde atterrissent sur le
 * même objet, donc toutes les tables sont au même endroit ; et un objet n'a pas
 * d'invocation, donc aucune connexion n'est bornée dans le temps.
 *
 * ## Pourquoi le gestionnaire tient tel quel
 *
 * Il garde ses tables en mémoire et travaille de façon synchrone. Dans un
 * processus qui peut être dupliqué, c'était précisément le défaut ; dans un
 * objet unique et monofilaire, c'est exactement ce qu'il faut — aucune
 * duplication possible, aucune écriture concurrente à arbitrer. On n'a donc
 * rien eu à remanier de la logique de belote.
 *
 * ## Ce qui reste à faire
 *
 * **La durabilité entre deux déploiements.** Les tables vivent dans la mémoire
 * de l'objet : un déploiement du worker les perd, comme aujourd'hui. Le
 * stockage de l'objet est là pour ça et Yamstom montre le chemin ; c'est le
 * prochain pas, et il ne touchera ni le protocole ni le client.
 *
 * **L'hibernation.** Sans elle, l'objet reste éveillé tant qu'une connexion est
 * ouverte. Le palier gratuit offre ~28 heures d'objet éveillé par jour, ce qui
 * couvre très largement le trafic actuel.
 */

import { CHANNEL_PATH } from '@belotom/engine';
import { Hub, RoomManager } from '@belotom/server';

import { Debit, FERMETURE_DEBIT, origineAdmise } from './porte.js';

export interface Env {
  SALON: DurableObjectNamespace;
  /** Les pages admises à ouvrir le canal (voir `porte.ts`). */
  ORIGINES?: string;
}

/**
 * Le nom de l'unique objet.
 *
 * `idFromName` est déterministe : c'est ce mot, et lui seul, qui garantit que
 * quatre joueurs partis de quatre coins du monde se retrouvent à la même table.
 */
const SINGLETON = 'salon';

export class Salon implements DurableObject {
  private readonly hub = new Hub();

  constructor() {
    this.hub.serve(new RoomManager(this.hub));
  }

  fetch(request: Request): Response {
    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('Ce point d’entrée attend une connexion WebSocket', { status: 426 });
    }

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    server.accept();

    const session = this.hub.attach(
      {
        send: (data) => {
          try {
            server.send(data);
          } catch {
            /* la fermeture suit, elle fera le ménage */
          }
        },
        close: () => {
          server.close();
        },
      },
      // L'adresse réelle du client, telle que Cloudflare la connaît. Elle ne
      // sert qu'au bridage des créations de table.
      request.headers.get('CF-Connecting-IP') ?? '',
    );

    // Une connexion ne se termine qu'une fois, qu'on la coupe ou qu'elle parte.
    let fini = false;
    const bye = (): void => {
      if (fini) return;
      fini = true;
      session.close();
    };

    // Le seau de jetons de cette connexion (voir `porte.ts`).
    const debit = new Debit();
    server.addEventListener('message', (event: MessageEvent) => {
      if (fini) return;
      if (!debit.accepter()) {
        server.close(FERMETURE_DEBIT, 'debit');
        bye();
        return;
      }
      session.receive(String(event.data));
    });

    server.addEventListener('close', bye);
    server.addEventListener('error', bye);

    return new Response(null, { status: 101, webSocket: client });
  }
}

export default {
  fetch(request: Request, env: Env): Response | Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/health') {
      return Response.json({ ok: true });
    }

    if (url.pathname !== CHANNEL_PATH) {
      return new Response('Rien ici', { status: 404 });
    }

    if (!origineAdmise(request.headers.get('Origin'), env.ORIGINES)) {
      return new Response('Origine refusée', { status: 403 });
    }

    return env.SALON.get(env.SALON.idFromName(SINGLETON)).fetch(request);
  },
};
