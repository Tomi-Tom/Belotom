import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { CompletedTrick, GameView, RoomView, SyncPayload } from '@belotom/engine';

import { HOLD, TRICK_BEATS } from '../anim/tokens.js';
import { createSyncQueue, useStore } from './store.js';

const room = { players: [], code: 'ABCD' } as unknown as RoomView;
const avant = { scores: [0, 0], deal: { lastTrick: null, points: [10, 0] } } as unknown as GameView;
const game = { scores: [0, 0], deal: { lastTrick: null, points: [10, 18] } } as unknown as GameView;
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
    file.push({ room, game: avant, events: [] } as unknown as SyncPayload);
    file.push(finDePli);
    vi.advanceTimersByTime(0);
    expect(useStore.getState().heldTrick).toBe(trick);
    expect(useStore.getState().trickPhase).toBe('land');

    // Les points du pli ne s'inscrivent pas pendant que la carte se pose…
    expect(useStore.getState().scores?.deal).toEqual([10, 0]);
    vi.advanceTimersByTime(TRICK_BEATS.land);
    expect(useStore.getState().trickPhase).toBe('read');
    expect(useStore.getState().scores?.deal).toEqual([10, 0]);

    vi.advanceTimersByTime(TRICK_BEATS.read);
    expect(useStore.getState().trickPhase).toBe('gather');
    // … mais quand le pli part vers son gagnant.
    expect(useStore.getState().scores?.deal).toEqual([10, 18]);
    expect(useStore.getState().syncing).toBe(true);

    vi.advanceTimersByTime(TRICK_BEATS.gather);
    expect(useStore.getState().heldTrick).toBeNull();
    expect(useStore.getState().trickPhase).toBeNull();
    expect(useStore.getState().displayedLastTrick).toBe(trick);
    file.clear();
    expect(HOLD.trick).toBe(TRICK_BEATS.land + TRICK_BEATS.read + TRICK_BEATS.gather);
  });
});

describe('file de synchronisation — distribution', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useStore.getState().reset();
  });
  afterEach(() => vi.useRealTimers());

  it("retient les enchères le temps que la donne soit servie", () => {
    const file = createSyncQueue();
    file.push({
      room,
      game,
      events: [{ type: 'deal-start', dealer: 0, turnedCard: '8C' }],
    } as unknown as SyncPayload);
    expect(useStore.getState().dealing).toBe(true);
    vi.advanceTimersByTime(HOLD.dealStart);
    expect(useStore.getState().dealing).toBe(false);
    file.clear();
  });
});
