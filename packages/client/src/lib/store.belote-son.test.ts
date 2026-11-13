import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { GameView, RoomView, SyncPayload } from '@belotom/engine';

const belote = vi.fn();
vi.mock('../audio/bruitages.js', async (original) => ({
  ...(await original<typeof import('../audio/bruitages.js')>()),
  belote: (...args: unknown[]) => belote(...args),
}));

const { BELOTE_ANNONCE } = await import('../anim/tokens.js');
const { BELOTE_PHASES } = await import('@belotom/engine');
const { createSyncQueue, useStore } = await import('./store.js');
const { FIXTURE_GAME, FIXTURE_ROOM } = await import('../test/fixtures.js');

const game = { ...FIXTURE_GAME, deal: { ...FIXTURE_GAME.deal, trump: 'H', trick: [] } } as GameView;

describe('file d’affichage — le verre de la belote', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useStore.getState().reset();
    belote.mockClear();
  });
  afterEach(() => vi.useRealTimers());

  it.each(['belote', 'rebelote'] as const)('%s : sonne une fois, quand le mot s’abat sur l’annonce', (step) => {
    const file = createSyncQueue();
    file.push({
      room: FIXTURE_ROOM as RoomView,
      game,
      events: [
        { type: 'card-played', seat: 1, card: step === 'belote' ? 'KH' : 'QH' },
        { type: 'belote', seat: 1, step },
      ],
    } as SyncPayload);
    vi.advanceTimersByTime(BELOTE_PHASES.lead + BELOTE_ANNONCE.impact[step] - 1);
    expect(belote).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(belote).toHaveBeenCalledTimes(1);
    expect(belote.mock.calls[0]![0]).toBe(step);
    vi.advanceTimersByTime(5000);
    expect(belote).toHaveBeenCalledTimes(1);
    file.clear();
  });
});
