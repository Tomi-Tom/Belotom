import { afterEach, describe, expect, it, vi } from 'vitest';

import { displayHold, DISPLAY_HOLD, type SyncPayload } from '@belotom/engine';

/**
 * Donne blanche : des robots qui passent tous, pour la provoquer à coup sûr.
 * Le joueur humain, lui, laisse filer son temps et le serveur passe pour lui.
 */
vi.mock('@belotom/engine', async (original) => ({
  ...(await original<typeof import('@belotom/engine')>()),
  chooseBid: () => ({ action: 'pass' as const }),
}));

const { RoomManager } = await import('./rooms.js');

describe('donne blanche', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('redonne seule, juste après le message, sans attendre de récapitulatif', () => {
    vi.useFakeTimers();
    const received: { at: number; readyAt: number; payload: SyncPayload }[] = [];
    let displayUntil = 0;
    const manager = new RoomManager({
      toSocket: (socketId, payload) => {
        if (socketId !== 's0') return;
        const at = Date.now();
        received.push({ at, readyAt: displayUntil, payload });
        displayUntil = Math.max(at, displayUntil) + displayHold(payload.events);
      },
      notice: () => {},
    });
    manager.createRoom('s0', 'Tom', { targetScore: 1000, forcedJack: false });
    manager.addBot('s0', 1);
    manager.addBot('s0', 2);
    manager.addBot('s0', 3);
    manager.startGame('s0');
    // Deux tours de parole, dont deux fois le temps de tour du joueur humain.
    vi.advanceTimersByTime(2 * 45_000 + 30_000);

    const blank = received.findIndex((entry) => entry.payload.events.some((event) => event.type === 'no-bid'));
    expect(blank).toBeGreaterThan(0);
    const closing = received[blank]!;
    const shownAt = Math.max(closing.at, closing.readyAt);
    // Le message « personne n'a pris » reste le temps d'être lu, pas plus.
    expect(displayHold(closing.payload.events)).toBe(DISPLAY_HOLD.noBid);
    expect(closing.payload.room.nextDealDeadline! - shownAt).toBe(DISPLAY_HOLD.noBid);

    const next = received.slice(blank + 1).find((entry) => entry.payload.events.some((event) => event.type === 'deal-start'));
    expect(next).toBeDefined();
    // Personne n'a cliqué : la redonne part d'elle-même, moins de 3 s après.
    expect(next!.at - shownAt).toBeLessThan(3000);
    expect(next!.at).toBeGreaterThanOrEqual(next!.readyAt);
  });
});
