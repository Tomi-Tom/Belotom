import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { CompletedTrick, GameView, RoomView, SyncPayload } from '@belotom/engine';

import { HOLD, TRICK_BEATS } from '../anim/tokens.js';
import { createSyncQueue, useStore } from './store.js';

const room = { players: [], code: 'ABCD' } as unknown as RoomView;
const game = { deal: { lastTrick: null } } as unknown as GameView;
const trick = { index: 0, cards: [], winner: 2, points: 18 } as unknown as CompletedTrick;

const finDePli: SyncPayload = {
  room,
  game,
  events: [{ type: 'card-played', seat: 0, card: '9H' }, { type: 'trick-end', trick }],
} as SyncPayload;

describe('file de synchronisation — pli complet', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useStore.getState().reset();
  });
  afterEach(() => vi.useRealTimers());

  it('rejoue la pose, la lecture, le regroupement puis la libération', () => {
    const file = createSyncQueue();
    file.push(finDePli);
    expect(useStore.getState().heldTrick).toBe(trick);
    expect(useStore.getState().trickPhase).toBe('land');

    vi.advanceTimersByTime(TRICK_BEATS.land);
    expect(useStore.getState().trickPhase).toBe('read');

    vi.advanceTimersByTime(TRICK_BEATS.read);
    expect(useStore.getState().trickPhase).toBe('gather');
    expect(useStore.getState().syncing).toBe(true);

    vi.advanceTimersByTime(TRICK_BEATS.gather);
    expect(useStore.getState().heldTrick).toBeNull();
    expect(useStore.getState().trickPhase).toBeNull();
    expect(useStore.getState().displayedLastTrick).toBe(trick);
    expect(HOLD.trick).toBe(TRICK_BEATS.land + TRICK_BEATS.read + TRICK_BEATS.gather);
  });
});
