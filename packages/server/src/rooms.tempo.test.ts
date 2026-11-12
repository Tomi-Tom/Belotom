import { afterEach, describe, expect, it, vi } from 'vitest';

import { displayHold, DEAL_SUMMARY_MS, THINKING, type GameEvent, type SyncPayload } from '@belotom/engine';

import { RoomManager } from './rooms.js';

/**
 * Tempo de la table, vu depuis l'écran d'un joueur.
 *
 * Le client montre les envois l'un après l'autre, chacun retenu
 * `displayHold(événements)`. On rejoue ici cette file pour savoir à quel
 * instant le tapis redevient lisible, et on vérifie que les robots attendent ce
 * moment avant de commencer à réfléchir.
 */

interface Received {
  at: number;
  /** Instant où le client avait fini de montrer tout ce qui précède. */
  readyAt: number;
  payload: SyncPayload;
}

function recordTable(targetScore: number) {
  const received: Received[] = [];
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
  const host = manager.createRoom('s0', 'Tom', { targetScore, forcedJack: false });
  manager.addBot('s0', 1);
  manager.addBot('s0', 2);
  manager.addBot('s0', 3);
  return { manager, host, received };
}

/** Le premier geste d'un envoi : une parole ou une carte, et de qui. */
function actor(events: readonly GameEvent[]): { seat: number; kind: 'pass' | 'take' | 'card' } | null {
  const first = events[0];
  if (first?.type === 'bid') return { seat: first.seat, kind: first.taken ? 'take' : 'pass' };
  if (first?.type === 'card-played') return { seat: first.seat, kind: 'card' };
  return null;
}

describe('tempo partagé avec l’affichage', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('ne fait jamais jouer un robot avant que le tapis soit lisible, plus sa réflexion', { timeout: 60_000 }, () => {
    vi.useFakeTimers();
    const { manager, received } = recordTable(2000);
    manager.startGame('s0');
    // Le joueur humain ne joue pas : le serveur joue pour lui au bout de son
    // temps de tour. Une heure de partie suffit pour plusieurs donnes.
    vi.advanceTimersByTime(60 * 60_000);

    const humanSeat = received.at(-1)!.payload.game!.seat;
    let checked = 0;
    let afterTrick = 0;
    for (let index = 1; index < received.length; index += 1) {
      const { at, readyAt, payload } = received[index]!;
      const who = actor(payload.events);
      if (!who || who.seat === humanSeat) continue;
      const floor = who.kind === 'pass' ? THINKING.pass[0] : who.kind === 'take' ? THINKING.take[0] : THINKING.forced[0];
      expect(at - readyAt).toBeGreaterThanOrEqual(floor);
      // Passer se décide vite : une donne blanche ne doit plus traîner.
      if (who.kind === 'pass') expect(at - readyAt).toBeLessThan(THINKING.pass[1]);
      checked += 1;
      if (received[index - 1]!.payload.events.some((event) => event.type === 'trick-end')) afterTrick += 1;
    }
    expect(checked).toBeGreaterThan(50);
    // Les entames qui suivent un pli sont bien couvertes par la vérification.
    expect(afterTrick).toBeGreaterThan(5);
  });

  it('laisse le récapitulatif entier à l’écran avant la donne suivante', { timeout: 60_000 }, () => {
    vi.useFakeTimers();
    const { manager, received } = recordTable(2000);
    manager.startGame('s0');
    vi.advanceTimersByTime(60 * 60_000);

    let summaries = 0;
    for (let index = 1; index < received.length; index += 1) {
      const { at, readyAt, payload } = received[index]!;
      if (!payload.events.some((event) => event.type === 'deal-start')) continue;
      // L'envoi qui clôt la donne précédente : il porte le résultat.
      const closing = received
        .slice(0, index)
        .reverse()
        .find((entry) => entry.payload.events.some((event) => event.type === 'deal-end'));
      // La toute première donne n'a pas de récapitulatif avant elle.
      if (!closing) continue;
      const end = closing.payload.events.find((event) => event.type === 'deal-end')!;
      if (end.type !== 'deal-end' || end.result.kind === 'no-bid') continue;
      // Le compte à rebours annoncé commence quand le dernier pli est ramassé.
      const shownAt = Math.max(closing.at, closing.readyAt) + displayHold(closing.payload.events);
      expect(closing.payload.room.nextDealDeadline! - shownAt).toBe(DEAL_SUMMARY_MS);
      expect(at - readyAt).toBeGreaterThanOrEqual(DEAL_SUMMARY_MS);
      summaries += 1;
    }
    expect(summaries).toBeGreaterThan(0);
  });

  it('ne décompte pas le temps de tour d’un joueur pendant que le pli se ramasse', () => {
    vi.useFakeTimers();
    const { manager, received } = recordTable(2000);
    manager.startGame('s0');
    vi.advanceTimersByTime(60 * 60_000);
    const humanSeat = received.at(-1)!.payload.game!.seat;
    const turns = received.filter(
      (entry) =>
        entry.payload.game?.deal.turn === humanSeat &&
        entry.payload.game.deal.phase === 'playing' &&
        entry.payload.events.some((event) => event.type === 'trick-end'),
    );
    for (const entry of turns) {
      const shownAt = Math.max(entry.at, entry.readyAt) + displayHold(entry.payload.events);
      expect(entry.payload.room.turnDeadline! - shownAt).toBeGreaterThanOrEqual(45_000);
    }
  });
});
