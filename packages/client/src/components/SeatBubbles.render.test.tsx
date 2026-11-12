import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { RoomView } from '@belotom/engine';

import { BUBBLE_MS } from '../anim/tokens.js';
import { describe as decrire, useStore } from '../lib/store.js';
import { bubblePlacement, SeatBubbles } from './SeatBubbles.js';

const room = {
  players: [
    { seat: 1, name: 'Robert' },
    { seat: 2, name: 'Ginette' },
  ],
} as unknown as RoomView;

describe('enchères dites à voix haute', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("traduit une passe et une prise en bulles rattachées au siège", () => {
    const [passe, prise] = decrire(
      [
        { type: 'bid', seat: 1, taken: false, forced: false },
        { type: 'bid', seat: 2, taken: true, suit: 'H', forced: false },
      ],
      room,
    );
    expect(passe).toMatchObject({ kind: 'bubble', seat: 1, text: 'Passe' });
    expect(prise).toMatchObject({ kind: 'bubble', seat: 2, text: 'Je prends', suit: 'H' });
  });

  it("ne fait pas parler le valet forcé", () => {
    expect(decrire([{ type: 'bid', seat: 1, taken: true, suit: 'S', forced: true }], room)).toEqual([]);
  });

  it('montre la bulle au siège puis la retire', () => {
    document.body.innerHTML = '<div data-seat-anchor="1"></div>';
    useStore.setState({
      announcements: [{ id: 99, kind: 'bubble', seat: 1, text: 'Passe', tone: 'neutral' }],
    });
    render(<SeatBubbles />);
    expect(screen.getByText('Passe')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(BUBBLE_MS + 10));
    expect(useStore.getState().announcements).toEqual([]);
  });

  it("pose la bulle à côté de l'avatar, vers le tapis ou sur le côté", () => {
    const centre = { x: 500, y: 400 };
    // Jamais sous l'avatar : le nom y est écrit.
    expect(bubblePlacement({ x: 480, y: 700, width: 40, height: 40 }, centre, 1000).side).toBe('right');
    expect(bubblePlacement({ x: 100, y: 380, width: 40, height: 40 }, centre, 1000).side).toBe('right');
    expect(bubblePlacement({ x: 900, y: 380, width: 40, height: 40 }, centre, 1000).side).toBe('left');
    expect(bubblePlacement({ x: 940, y: 50, width: 40, height: 40 }, centre, 1000).side).toBe('left');
  });
});
