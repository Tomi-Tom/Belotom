/** Actions utilisateur : un seul endroit où l'on parle au serveur. */

import type { Card, GameOptions, JoinResult, Seat, Suit } from '@belotom/engine';

import { loadToken, saveName, saveToken } from './identity.js';
import { request } from './socket.js';
import { useStore } from './store.js';

/**
 * Une seule action de jeu à la fois : sans ce garde-fou, un double clic part
 * deux fois et la seconde revient en « ce n'est pas à vous de jouer ».
 *
 * Le verrou porte une échéance plutôt qu'un simple booléen : un drapeau resté
 * bloqué interdirait de jouer pour le reste de la partie, sans rien dire. Au
 * pire, on attend le temps d'un accusé de réception.
 */
const ACTION_LOCK_MS = 8_000;
let busyUntil = 0;

function notify(error: unknown): void {
  const message = error instanceof Error ? error.message : 'Action impossible';
  useStore.getState().pushNotice(message, 'error');
}

/** Exécute une action et signale l'échec au joueur sans casser l'interface. */
async function run<T>(task: () => Promise<T>): Promise<T | undefined> {
  try {
    return await task();
  } catch (error) {
    notify(error);
    return undefined;
  }
}

/** Comme `run`, mais ignore l'appel si une action de jeu est déjà en cours. */
async function runOnce<T>(task: () => Promise<T>): Promise<T | undefined> {
  if (Date.now() < busyUntil) return undefined;
  busyUntil = Date.now() + ACTION_LOCK_MS;
  try {
    return await run(task);
  } finally {
    busyUntil = 0;
  }
}

export async function createRoom(name: string, options: GameOptions): Promise<string | undefined> {
  saveName(name);
  const result = await run(() =>
    request<'room:create', JoinResult>('room:create', { name, options }),
  );
  if (!result) return undefined;
  saveToken(result.code, result.token);
  useStore.getState().setPlayerId(result.playerId);
  location.hash = `#/t/${result.code}`;
  return result.code;
}

export async function joinRoom(code: string, name: string): Promise<string | undefined> {
  saveName(name);
  const normalized = code.trim().toUpperCase();
  const result = await run(() =>
    request<'room:join', JoinResult>('room:join', {
      code: normalized,
      name,
      token: loadToken(normalized),
    }),
  );
  if (!result) return undefined;
  saveToken(result.code, result.token);
  useStore.getState().setPlayerId(result.playerId);
  location.hash = `#/t/${result.code}`;
  return result.code;
}

export const chooseSeat = (seat: Seat | null) =>
  run(() => request<'room:seat', null>('room:seat', { seat }));

/**
 * Mélanger les équipes.
 *
 * À la belote, les équipes sont les sièges : le zéro avec le deux contre le un
 * avec le trois. Redistribuer les places au hasard est donc la seule façon de
 * refaire les paires, et elle évite la conversation pénible de qui joue avec
 * qui.
 */
/**
 * Prendre la place d'un robot, en pleine partie.
 *
 * Réservé à ceux qui regardent : on entre en spectateur, on voit le tapis et
 * les scores, puis on choisit son siège. Le jeton rendu est celui de la place,
 * il remplace celui — vide — du spectateur.
 */
export async function takeSeat(seat: Seat): Promise<void> {
  const result = await run(() =>
    request<'room:take-seat', JoinResult>('room:take-seat', { seat }),
  );
  if (!result) return;
  saveToken(result.code, result.token);
  useStore.getState().setPlayerId(result.playerId);
}

export const shuffleSeats = () =>
  run(() => request<'room:shuffle', null>('room:shuffle', {}));

export const addBot = (seat: Seat) =>
  run(() => request<'room:add-bot', null>('room:add-bot', { seat }));

export const removeBot = (seat: Seat) =>
  run(() => request<'room:remove-bot', null>('room:remove-bot', { seat }));

export const updateOptions = (options: GameOptions) =>
  run(() => request<'room:options', null>('room:options', { options }));

export const startGame = () => run(() => request<'room:start', null>('room:start', {}));

export const rematch = () => run(() => request<'room:rematch', null>('room:rematch', {}));

export const setAway = (away: boolean) =>
  run(() => request<'room:away', null>('room:away', { away }));

export const playCard = (card: Card) =>
  runOnce(() => request<'game:play', null>('game:play', { card }));

export const bid = (action: 'take' | 'pass', suit?: Suit) =>
  runOnce(() =>
    request<'game:bid', null>('game:bid', { action, ...(suit ? { suit } : {}) }),
  );

export const readyForNextDeal = () => run(() => request<'game:ready', null>('game:ready', {}));

export async function leaveRoom(): Promise<void> {
  await run(() => request<'room:leave', null>('room:leave', {}));
  useStore.getState().reset();
  location.hash = '#/';
}
