import { describe, expect, it } from 'vitest';

import type { CompletedTrick, DealResult, GameEvent, RoomView } from '@belotom/engine';

import { FIXTURE_ROOM } from '../test/fixtures.js';
import { beloteSpeech, criesOf, cutKind, placeBox } from './cries.js';

const room = FIXTURE_ROOM as RoomView;

describe('cutKind — ce qui fait crier « Coupé ! »', () => {
  it('un atout sur une autre couleur demandée est une coupe', () => {
    expect(cutKind([{ seat: 1, card: 'AS' }], { seat: 2, card: '7H' }, 'H')).toBe('coupe');
  });

  it('l’entame, une carte de la couleur ou un pli d’atout ne sont pas des coupes', () => {
    expect(cutKind([], { seat: 2, card: '7H' }, 'H')).toBeNull();
    expect(cutKind([{ seat: 1, card: 'AS' }], { seat: 2, card: '10S' }, 'H')).toBeNull();
    expect(cutKind([{ seat: 1, card: '8H' }], { seat: 2, card: 'JH' }, 'H')).toBeNull();
  });

  it('sur un pli déjà coupé, seule la surcoupe se crie, pas la sous-coupe', () => {
    const coupe = [
      { seat: 1 as const, card: 'AS' as const },
      { seat: 2 as const, card: 'QH' as const },
    ];
    expect(cutKind(coupe, { seat: 3, card: '9H' }, 'H')).toBe('surcoupe');
    expect(cutKind(coupe, { seat: 3, card: '7H' }, 'H')).toBeNull();
  });
});

describe('criesOf — les cris d’un envoi du serveur', () => {
  it('la belote dit qui annonce, sans les points ; la rebelote dit les 20 points et l’équipe', () => {
    expect(beloteSpeech(room, 1, 'belote')).toBe('Denis : belote.');
    expect(beloteSpeech(room, 1, 'rebelote')).toBe('Denis : rebelote. 20 points pour Denis et Bruno.');
    const { beats } = criesOf(
      [
        { type: 'card-played', seat: 1, card: 'KH' },
        { type: 'belote', seat: 1, step: 'belote' },
      ],
      room,
      'H',
      [],
    );
    expect(beats).toEqual([{ seat: 1, step: 'belote', trump: 'H', name: 'Denis', speech: 'Denis : belote.' }]);
  });

  it('un roi d’atout qui coupe crie « Belote ! », pas « Coupé ! »', () => {
    const cries = criesOf(
      [
        { type: 'card-played', seat: 2, card: 'KH' },
        { type: 'belote', seat: 2, step: 'belote' },
      ],
      room,
      'H',
      [{ seat: 1, card: 'AS' }],
    );
    expect(cries.beats).toHaveLength(1);
    expect(cries.stickers).toEqual([]);
  });

  it('une coupe se lit au nom du joueur', () => {
    const { stickers } = criesOf([{ type: 'card-played', seat: 3, card: '8H' }], room, 'H', [
      { seat: 2, card: 'AS' },
    ]);
    expect(stickers).toEqual([{ kind: 'coupe', seat: 3, speech: 'Bruno coupe.' }]);
  });

  const lastTrick = { index: 7, winner: 2, cards: [], leader: 2, points: 20 } as unknown as CompletedTrick;

  it('le huitième pli crie « Dix de der » pour son gagnant', () => {
    const { stickers } = criesOf([{ type: 'trick-end', trick: lastTrick }], room, 'H', []);
    expect(stickers).toEqual([{ kind: 'dix-de-der', seat: 2, speech: 'Dix de der pour Alice.' }]);
  });

  it('au capot, le capot l’emporte sur le dix de der', () => {
    const result = { kind: 'capot-takers', tricksWon: [8, 0] } as unknown as DealResult;
    const events: GameEvent[] = [
      { type: 'trick-end', trick: lastTrick },
      { type: 'deal-end', result },
    ];
    const { stickers } = criesOf(events, room, 'H', []);
    expect(stickers).toEqual([
      { kind: 'capot', seat: null, speech: 'Capot ! Chloé et Alice font les huit plis.' },
    ]);
  });
});

describe('placeBox — où poser le tampon', () => {
  const bounds = { x: 0, y: 0, w: 400, h: 400 };

  it('se pose au point idéal quand il est libre', () => {
    const { center, overlap } = placeBox({ w: 40, h: 20 }, { x: 100, y: 100 }, bounds, []);
    expect(overlap).toBe(0);
    expect(Math.hypot(center.x - 100, center.y - 100)).toBeLessThan(8);
  });

  it('s’écarte du pli plutôt que de le couvrir', () => {
    const pli = { x: 150, y: 150, w: 100, h: 100 };
    const { center, overlap } = placeBox({ w: 60, h: 30 }, { x: 200, y: 200 }, bounds, [pli]);
    expect(overlap).toBe(0);
    const outside =
      center.x + 30 <= pli.x || center.x - 30 >= pli.x + pli.w || center.y + 15 <= pli.y || center.y - 15 >= pli.y + pli.h;
    expect(outside).toBe(true);
  });

  it('reste dans le cadre', () => {
    const { center } = placeBox({ w: 60, h: 30 }, { x: -50, y: 900 }, bounds, []);
    expect(center.x).toBeGreaterThanOrEqual(30);
    expect(center.y).toBeLessThanOrEqual(400 - 15 + 0.5);
  });
});
