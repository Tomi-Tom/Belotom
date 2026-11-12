import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { CompletedTrick, PlayerInfo } from '@belotom/engine';

import { rememberOrigin } from '../anim/flight.js';
import { LastTrick } from './LastTrick.js';

const joueurs = [{ seat: 1, name: 'Robert' }] as unknown as PlayerInfo[];
const pli = (index: number, cartes: string[]): CompletedTrick =>
  ({
    index,
    winner: 1,
    points: 10,
    cards: cartes.map((card, seat) => ({ seat, card })),
  }) as unknown as CompletedTrick;

const props = { mySeat: 0 as const, trump: null, players: joueurs, width: 50, dealKey: 1, compact: false };

describe('<LastTrick> — encart du dernier pli', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('réserve la place d’un pli avant le premier', () => {
    const { container } = render(<LastTrick {...props} trick={null} />);
    const boite = container.querySelector<HTMLElement>('[data-last-trick-box]')!;
    expect(parseFloat(boite.style.height)).toBeGreaterThan(100);
    expect(screen.getByText('Aucun pli joué pour l’instant.')).toBeInTheDocument();
  });

  it('garde l’ancien pli tant que le nouveau est en vol', () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      left: 0, top: 0, width: 50, height: 71, right: 50, bottom: 71, x: 0, y: 0, toJSON: () => ({}),
    });
    const premier = pli(0, ['7H', '8H', '9H', 'JH']);
    const second = pli(1, ['7S', '8S', '9S', 'JS']);
    const { rerender, container } = render(<LastTrick {...props} trick={premier} />);
    for (const carte of second.cards) {
      rememberOrigin(`1:${carte.card}`, { cx: 600, cy: 400, width: 100, rotate: 0 });
    }
    rerender(<LastTrick {...props} trick={second} />);
    // L'ancien pli est toujours lisible…
    expect(container.textContent).toContain('7H');
    // … et le nouveau finit par le remplacer.
    act(() => vi.advanceTimersByTime(1000));
    expect(container.textContent).not.toContain('7H');
  });
});
