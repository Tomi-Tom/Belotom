import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SPOTLIGHT_MS } from '../anim/tokens.js';
import { useStore } from '../lib/store.js';
import { Announcements, Spotlights, spotlightTop } from './Overlays.js';

describe('<Spotlights>', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  it('ne relance pas sa minuterie quand un autre message arrive (B6)', () => {
    useStore.setState({
      announcements: [{ id: 1, kind: 'spotlight', text: 'Belote !', tone: 'gold' }],
    });
    render(<Spotlights />);
    act(() => vi.advanceTimersByTime(SPOTLIGHT_MS - 200));
    act(() =>
      useStore.setState((state) => ({
        announcements: [...state.announcements, { id: 2, kind: 'toast', text: 'Second tour', tone: 'neutral' }],
      })),
    );
    act(() => vi.advanceTimersByTime(300));
    expect(useStore.getState().announcements.map((a) => a.id)).toEqual([2]);
  });

  it('se pose sous le pli quand des cartes sont sur le tapis (B7)', () => {
    document.body.innerHTML = `
      <div data-table-center><div data-trick-card="KH"></div></div>
      <footer></footer>`;
    const rect = (top: number, bottom: number) =>
      ({ top, bottom, left: 0, right: 100, width: 100, height: bottom - top, x: 0, y: top, toJSON: () => ({}) });
    document.querySelector('[data-table-center]')!.getBoundingClientRect = () => rect(200, 500);
    document.querySelector('footer')!.getBoundingClientRect = () => rect(700, 1000);
    expect(spotlightTop()).toBe(600);
  });

  it('garde le centre quand le tapis est vide', () => {
    document.body.innerHTML = '<div data-table-center></div>';
    expect(spotlightTop()).toBeNull();
  });
});

describe('<Announcements> — la donne blanche', () => {
  it('écrit « Personne n’a pris » sur l’ardoise du comptoir, lisible au lecteur d’écran', () => {
    useStore.setState({
      announcements: [
        { id: 7, kind: 'toast', text: 'Personne n’a pris — on redonne', tone: 'neutral', objet: 'redonne' },
      ],
    });
    const { container } = render(<Announcements />);
    expect(container.querySelector('[data-fenetre="redonne"]')).not.toBeNull();
    expect(container.textContent).toContain('Personne n’a pris — on redonne');
  });
});
