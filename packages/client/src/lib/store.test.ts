import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  BELOTE_PHASES,
  displayHold,
  DISPLAY_HOLD,
  TRICK_PHASES,
  type CompletedTrick,
  type GameEvent,
  type GameView,
  type RoomView,
  type SyncPayload,
} from '@belotom/engine';

import { createSyncQueue, useStore } from './store.js';

const room = { players: [], code: 'ABCD' } as unknown as RoomView;
const avant = { scores: [0, 0], deal: { lastTrick: null, points: [10, 0] } } as unknown as GameView;
const game = { scores: [0, 0], deal: { lastTrick: null, points: [10, 18] } } as unknown as GameView;
const trick = { index: 0, cards: [], winner: 2, points: 18 } as unknown as CompletedTrick;
const der = { index: 7, cards: [], winner: 2, points: 18 } as unknown as CompletedTrick;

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

  it('rejoue la pose, la lecture, le regroupement, le ramassage, au tempo du moteur', () => {
    const file = createSyncQueue();
    file.push({ room, game: avant, events: [] } as unknown as SyncPayload);
    file.push(finDePli);
    vi.advanceTimersByTime(0);
    expect(useStore.getState().heldTrick).toBe(trick);
    expect(useStore.getState().trickPhase).toBe('land');

    // Les points du pli ne s'inscrivent pas pendant que la carte se pose…
    expect(useStore.getState().scores?.deal).toEqual([10, 0]);
    vi.advanceTimersByTime(TRICK_PHASES.land);
    expect(useStore.getState().trickPhase).toBe('read');
    expect(useStore.getState().scores?.deal).toEqual([10, 0]);

    vi.advanceTimersByTime(TRICK_PHASES.read);
    expect(useStore.getState().trickPhase).toBe('gather');
    // … mais quand le pli part vers son gagnant.
    expect(useStore.getState().scores?.deal).toEqual([10, 18]);
    expect(useStore.getState().syncing).toBe(true);

    // Regroupé : il quitte le tapis et vole vers l'encart du dernier pli.
    vi.advanceTimersByTime(TRICK_PHASES.gather);
    expect(useStore.getState().heldTrick).toBeNull();
    expect(useStore.getState().trickPhase).toBeNull();
    expect(useStore.getState().displayedLastTrick).toBe(trick);
    // Le ramassage se joue encore : l'envoi suivant attend.
    expect(useStore.getState().syncing).toBe(true);

    vi.advanceTimersByTime(TRICK_PHASES.collect);
    expect(useStore.getState().syncing).toBe(false);
    file.clear();
  });

  it('laisse au dernier pli le temps du « +10 de der » avant de le regrouper', () => {
    const file = createSyncQueue();
    file.push({ room, game, events: [{ type: 'trick-end', trick: der }] } as unknown as SyncPayload);
    vi.advanceTimersByTime(TRICK_PHASES.land + TRICK_PHASES.read);
    expect(useStore.getState().trickPhase).toBe('read');
    vi.advanceTimersByTime(DISPLAY_HOLD.lastTrickBonus);
    expect(useStore.getState().trickPhase).toBe('gather');
    vi.advanceTimersByTime(TRICK_PHASES.gather);
    expect(useStore.getState().heldTrick).toBeNull();
    vi.advanceTimersByTime(TRICK_PHASES.collect - 1);
    expect(useStore.getState().syncing).toBe(true);
    vi.advanceTimersByTime(1);
    expect(useStore.getState().syncing).toBe(false);
    file.clear();
  });
});

describe('file de synchronisation — belote sur la 4ᵉ carte', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useStore.getState().reset();
  });
  afterEach(() => vi.useRealTimers());

  const atout = { ...game, deal: { ...game.deal, trump: 'H', trick: [] } } as unknown as GameView;

  it('l’annonce passe d’abord : le pli reste posé dessous, puis se lit et se ramasse', () => {
    const file = createSyncQueue();
    file.push({
      room,
      game: atout,
      events: [
        { type: 'card-played', seat: 0, card: 'QH' },
        { type: 'belote', seat: 0, step: 'rebelote' },
        { type: 'trick-end', trick },
      ],
    } as unknown as SyncPayload);
    expect(useStore.getState().beloteBeats).toHaveLength(1);
    expect(useStore.getState().trickPhase).toBe('land');
    // Tant que l'annonce couvre la table, le pli ne bouge pas.
    vi.advanceTimersByTime(TRICK_PHASES.land + BELOTE_PHASES.rebelote - 1);
    expect(useStore.getState().trickPhase).toBe('land');
    expect(useStore.getState().heldTrick).toBe(trick);
    vi.advanceTimersByTime(1);
    expect(useStore.getState().trickPhase).toBe('read');
    vi.advanceTimersByTime(TRICK_PHASES.read);
    expect(useStore.getState().trickPhase).toBe('gather');
    vi.advanceTimersByTime(TRICK_PHASES.gather);
    expect(useStore.getState().heldTrick).toBeNull();
    vi.advanceTimersByTime(TRICK_PHASES.collect - 1);
    expect(useStore.getState().syncing).toBe(true);
    vi.advanceTimersByTime(1);
    expect(useStore.getState().syncing).toBe(false);
    file.clear();
  });

  it('le dix de der du même envoi attend la fin de l’annonce', () => {
    useStore.getState().applyStep({
      room,
      game: atout,
      events: [
        { type: 'card-played', seat: 0, card: 'KH' },
        { type: 'belote', seat: 0, step: 'belote' },
        { type: 'trick-end', trick: der },
      ],
    } as unknown as SyncPayload);
    const [dix] = useStore.getState().stickers;
    expect(dix?.kind).toBe('dix-de-der');
    expect(dix?.delay).toBe(BELOTE_PHASES.belote);
  });
});

describe('file de synchronisation — distribution', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useStore.getState().reset();
  });
  afterEach(() => vi.useRealTimers());

  it('retient les enchères le temps que la donne soit servie', () => {
    const file = createSyncQueue();
    file.push({
      room,
      game,
      events: [{ type: 'deal-start', dealer: 0, turnedCard: '8C' }],
    } as unknown as SyncPayload);
    expect(useStore.getState().dealing).toBe(true);
    vi.advanceTimersByTime(DISPLAY_HOLD.dealStart);
    expect(useStore.getState().dealing).toBe(false);
    file.clear();
  });
});

/**
 * Le serveur compte `room.displayUntil = max(maintenant, displayUntil) +
 * displayHold(événements)` et ne fait réfléchir un robot qu'ensuite. Le client
 * doit retenir chaque envoi exactement autant : sinon le robot joue pendant
 * que le pli est encore à l'écran, ou la table attend pour rien.
 */
describe('un seul tempo : le client retient ce que le serveur attend', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useStore.getState().reset();
  });
  afterEach(() => vi.useRealTimers());

  const envoi = (events: GameEvent[]): SyncPayload =>
    ({ room, game, events }) as unknown as SyncPayload;

  /** Une donne type, du service au dernier pli, telle que le serveur l'envoie. */
  const donne: GameEvent[][] = [
    [{ type: 'deal-start', dealer: 0, turnedCard: 'JH' }],
    [{ type: 'bid', seat: 1, taken: false, forced: false }],
    [{ type: 'bid', seat: 2, taken: false, forced: false }],
    [{ type: 'bid', seat: 3, taken: false, forced: false }],
    [{ type: 'bid', seat: 0, taken: false, forced: false }, { type: 'bidding-round-2' }],
    [
      { type: 'bid', seat: 1, taken: true, suit: 'H', forced: false },
      { type: 'contract', taker: 1, trump: 'H', forced: false },
      { type: 'hands-completed' },
    ],
    [{ type: 'card-played', seat: 1, card: 'KH' }, { type: 'belote', seat: 1, step: 'belote' }],
    [{ type: 'card-played', seat: 2, card: '7H' }],
    [{ type: 'card-played', seat: 3, card: '8H' }],
    [{ type: 'card-played', seat: 0, card: '9C' }, { type: 'trick-end', trick }],
    [{ type: 'card-played', seat: 1, card: 'QH' }, { type: 'belote', seat: 1, step: 'rebelote' }],
    [
      { type: 'card-played', seat: 0, card: 'AS' },
      { type: 'trick-end', trick: der },
    ],
  ] as unknown as GameEvent[][];

  it('chaque envoi reste à l’écran exactement displayHold(événements)', () => {
    const appliques: number[] = [];
    let precedent = useStore.getState().game;
    const stop = useStore.subscribe((state) => {
      if (state.game !== precedent) appliques.push(Date.now());
      precedent = state.game;
    });
    const t0 = Date.now();
    const file = createSyncQueue();
    // Chaque envoi est une nouvelle vue : la souscription voit chaque étape.
    for (const events of donne) file.push({ ...envoi(events), game: { ...game } as GameView });

    vi.advanceTimersByTime(60_000);
    expect(useStore.getState().syncing).toBe(false);
    stop();

    // Chaque étape reste à l'écran exactement sa pause. Une pause nulle (une
    // carte posée, une enchère) cède la main au tour suivant de la boucle
    // d'évènements : une milliseconde avec les minuteries simulées.
    expect(appliques).toHaveLength(donne.length);
    donne.slice(0, -1).forEach((events, n) => {
      const ecart = appliques[n + 1]! - appliques[n]!;
      const hold = displayHold(events);
      if (hold > 0) expect(ecart, `étape ${String(n)}`).toBe(hold);
      else expect(ecart, `étape ${String(n)}`).toBeLessThanOrEqual(1);
    });
    expect(appliques[0]).toBe(t0);
    file.clear();
  });

  it('une donne blanche retient le message « on redonne » le temps prévu', () => {
    const file = createSyncQueue();
    file.push(
      envoi([
        { type: 'bid', seat: 0, taken: false, forced: false },
        { type: 'no-bid' },
      ] as GameEvent[]),
    );
    expect(useStore.getState().announcements.some((a) => /Personne n’a pris/.test(a.text))).toBe(true);
    vi.advanceTimersByTime(DISPLAY_HOLD.noBid - 1);
    expect(useStore.getState().syncing).toBe(true);
    vi.advanceTimersByTime(1);
    expect(useStore.getState().syncing).toBe(false);
    file.clear();
  });
});
