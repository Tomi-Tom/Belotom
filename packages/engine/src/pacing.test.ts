import { describe, expect, it } from 'vitest';

import {
  beloteShift,
  displayHold,
  BELOTE_PHASES,
  thinkingDelay,
  DEAL_SUMMARY_MS,
  DISPLAY_HOLD,
  THINKING,
  TRICK_HOLD_MS,
  TRICK_PHASES,
} from './pacing.js';
import type { CompletedTrick, GameEvent, Rng } from './types.js';

function seeded(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const trick = (index: number): CompletedTrick => ({
  index,
  leader: 0,
  cards: [
    { seat: 0, card: 'AS' },
    { seat: 1, card: '7S' },
    { seat: 2, card: '8S' },
    { seat: 3, card: '9S' },
  ],
  winner: 0,
  points: 11,
});

describe('pauses d’affichage', () => {
  it('découpe le pli en atterrissage, lecture immobile, regroupement, ramassage', () => {
    expect(TRICK_PHASES).toEqual({ land: 300, read: 650, gather: 450, collect: 300 });
    expect(TRICK_HOLD_MS).toBe(1700);
  });

  it('retient le pli complet, et un peu plus au dernier pour le dix de der', () => {
    const fourth: GameEvent[] = [
      { type: 'card-played', seat: 3, card: '9S' },
      { type: 'trick-end', trick: trick(2) },
    ];
    expect(displayHold(fourth)).toBe(1700);
    expect(displayHold([{ type: 'trick-end', trick: trick(7) }])).toBe(1700 + DISPLAY_HOLD.lastTrickBonus);
  });

  it('garde la plus longue pause quand plusieurs moments se superposent', () => {
    const take: GameEvent[] = [
      { type: 'bid', seat: 1, taken: true, suit: 'H', forced: false },
      { type: 'contract', taker: 1, trump: 'H', round: 1, forced: false },
      { type: 'hands-completed' },
    ];
    expect(displayHold(take)).toBe(DISPLAY_HOLD.contract);
  });

  it('retient la belote et la rebelote le temps de leur annonce en plein écran', () => {
    expect(BELOTE_PHASES).toEqual({ lead: 300, belote: 1750, rebelote: 2500 });
    const roi: GameEvent[] = [
      { type: 'card-played', seat: 1, card: 'KH' },
      { type: 'belote', seat: 1, step: 'belote' },
    ];
    const dame: GameEvent[] = [
      { type: 'card-played', seat: 1, card: 'QH' },
      { type: 'belote', seat: 1, step: 'rebelote' },
    ];
    // La carte se pose (300 ms), puis l'annonce passe en entier.
    expect(displayHold(roi)).toBe(300 + 1750);
    expect(displayHold(dame)).toBe(300 + 2500);
    expect(DISPLAY_HOLD.belote).toBe(2050);
    expect(DISPLAY_HOLD.rebelote).toBe(2800);
    expect(beloteShift(roi)).toBe(1750);
    expect(beloteShift([{ type: 'card-played', seat: 1, card: 'KH' }])).toBe(0);
  });

  it('une belote sur la 4ᵉ carte passe avant le pli : le pli attend la fin de l’annonce', () => {
    const fermeture: GameEvent[] = [
      { type: 'card-played', seat: 1, card: 'QH' },
      { type: 'belote', seat: 1, step: 'rebelote' },
      { type: 'trick-end', trick: trick(3) },
    ];
    expect(displayHold(fermeture)).toBe(2500 + DISPLAY_HOLD.trick);
    expect(
      displayHold([
        { type: 'belote', seat: 1, step: 'belote' },
        { type: 'trick-end', trick: trick(7) },
      ]),
    ).toBe(1750 + DISPLAY_HOLD.trick + DISPLAY_HOLD.lastTrickBonus);
  });

  it('ne retient pas une simple parole, mais retient le second tour et la donne blanche', () => {
    expect(displayHold([{ type: 'bid', seat: 1, taken: false, forced: false }])).toBe(0);
    expect(displayHold([{ type: 'card-played', seat: 1, card: '7H' }])).toBe(0);
    expect(displayHold([{ type: 'bidding-round-2' }])).toBe(900);
    expect(displayHold([{ type: 'no-bid' }])).toBe(1800);
    expect(displayHold([{ type: 'deal-start', dealer: 0, turnedCard: 'JH' }])).toBe(1800);
  });

  it('laisse huit secondes de récapitulatif', () => {
    expect(DEAL_SUMMARY_MS).toBe(8000);
  });
});

describe('réflexion des robots', () => {
  it('passe vite, prend en hésitant, et ne fait pas semblant sur un coup forcé', () => {
    const rng = seeded(11);
    for (let trial = 0; trial < 200; trial += 1) {
      const pass = thinkingDelay(rng, 'pass');
      expect(pass).toBeGreaterThanOrEqual(700);
      expect(pass).toBeLessThan(1300);
      const take = thinkingDelay(rng, 'take');
      expect(take).toBeGreaterThanOrEqual(1400);
      expect(take).toBeLessThan(2400);
      const play = thinkingDelay(rng, 'play');
      expect(play).toBeGreaterThanOrEqual(800);
      expect(play).toBeLessThan(1600);
      const forced = thinkingDelay(rng, 'forced');
      expect(forced).toBeGreaterThanOrEqual(450);
      expect(forced).toBeLessThan(800);
    }
    expect(THINKING.pass[1]).toBeLessThanOrEqual(THINKING.take[0]);
  });
});
