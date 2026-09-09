/**
 * Le routeur du worker, seul.
 *
 * `Salon.fetch` exige un vrai `WebSocketPair` : il reste hors de portée d'un
 * test unitaire léger. Ce qu'on fige ici, c'est le routage — `/health` et le
 * refus de tout le reste — c'est-à-dire précisément la régression qu'aucune
 * vérification automatique ne voyait passer sur le paquet qui sert la
 * production.
 */

import { describe, expect, it } from 'vitest';

import worker from './index.js';

const env = { SALON: {} as DurableObjectNamespace };

describe('worker (point d’entrée du Durable Object)', () => {
  it('répond /health sans toucher au Durable Object', async () => {
    const res = await worker.fetch(new Request('https://x/health'), env);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });

  it('refuse toute route inconnue', async () => {
    const res = await worker.fetch(new Request('https://x/rien-du-tout'), env);
    expect(res.status).toBe(404);
  });
});
