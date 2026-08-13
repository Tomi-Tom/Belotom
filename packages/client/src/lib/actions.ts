/** Actions utilisateur : un seul endroit où l'on parle au serveur. */

import type { Card, GameOptions, Seat, Suit } from '@belotom/engine';

import { loadPlayerId, saveName, savePlayerId } from './identity.js';
import { request } from './socket.js';
import { useStore } from './store.js';

interface JoinResult {
  playerId: string;
  code: string;
}

function fail(error: unknown): never {
  const message = error instanceof Error ? error.message : 'Action impossible';
  useStore.getState().pushNotice(message, 'error');
  throw error;
}

export async function createRoom(name: string, options: GameOptions): Promise<string> {
  saveName(name);
  try {
    const result = await request<'room:create', JoinResult>('room:create', { name, options });
    savePlayerId(result.code, result.playerId);
    useStore.getState().setPlayerId(result.playerId);
    location.hash = `#/t/${result.code}`;
    return result.code;
  } catch (error) {
    return fail(error);
  }
}

export async function joinRoom(code: string, name: string): Promise<string> {
  saveName(name);
  const normalized = code.trim().toUpperCase();
  try {
    const result = await request<'room:join', JoinResult>('room:join', {
      code: normalized,
      name,
      playerId: loadPlayerId(normalized),
    });
    savePlayerId(result.code, result.playerId);
    useStore.getState().setPlayerId(result.playerId);
    location.hash = `#/t/${result.code}`;
    return result.code;
  } catch (error) {
    return fail(error);
  }
}

export const chooseSeat = (seat: Seat | null) =>
  request<'room:seat', null>('room:seat', { seat }).catch(fail);

export const updateOptions = (options: GameOptions) =>
  request<'room:options', null>('room:options', { options }).catch(fail);

export const startGame = () => request<'room:start', null>('room:start', {}).catch(fail);

export const playCard = (card: Card) =>
  request<'game:play', null>('game:play', { card }).catch(fail);

export const bid = (action: 'take' | 'pass', suit?: Suit) =>
  request<'game:bid', null>('game:bid', { action, ...(suit ? { suit } : {}) }).catch(fail);

export const readyForNextDeal = () =>
  request<'game:ready', null>('game:ready', {}).catch(fail);

export async function leaveRoom(): Promise<void> {
  try {
    await request<'room:leave', null>('room:leave', {});
  } finally {
    useStore.getState().reset();
    location.hash = '#/';
  }
}
