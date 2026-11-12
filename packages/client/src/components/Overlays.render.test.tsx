import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { capot } from '../audio/bruitages.js';

import { FIXTURE_GAME, FIXTURE_ROOM } from '../test/fixtures.js';
import { DealSummary, GameOver, wantsDealSummary } from './Overlays.js';

vi.mock('../audio/bruitages.js', () => ({ capot: vi.fn(), victoire: vi.fn(), defaite: vi.fn() }));

describe('<GameOver>', () => {
  it('affiche le verdict et le score final via l’écran de fin commun', () => {
    const finished = {
      ...FIXTURE_GAME,
      status: 'finished' as const,
      winner: 0 as const,
      scores: [1005, 940] as [number, number],
    };
    render(
      <GameOver game={finished} room={FIXTURE_ROOM} onRestart={vi.fn()} onLeave={vi.fn()} isHost />,
    );
    // Le score apparaît deux fois, et c'est voulu : le chiffre visible, et
    // l'annonce de la région live sans laquelle la fin de partie est muette
    // pour un lecteur d'écran.
    expect(screen.getAllByText(/1005 – 940/)).toHaveLength(2);
    expect(screen.getByRole('link', { name: /arcade/i })).toBeInTheDocument();
    // Le gabarit commun impose l'ordre REJOUER · ARCADE · PARTAGER : c'est
    // « REJOUER » qui doit être là, pas la « Revanche » de la maison.
    expect(screen.getByRole('button', { name: /rejouer/i })).toBeInTheDocument();
  });
});

describe('<DealSummary> — la craie', () => {
  it('marque une donne chutée d’une barre de craie', () => {
    const game = {
      ...FIXTURE_GAME,
      deal: {
        ...FIXTURE_GAME.deal,
        phase: 'over' as const,
        result: {
          kind: 'fail' as const,
          dealer: 3 as const,
          taker: 0 as const,
          trump: 'H' as const,
          raw: [60, 102] as [number, number],
          scored: [0, 162] as [number, number],
          totals: [180, 302] as [number, number],
          tricksWon: [3, 5] as [number, number],
          beloteTeam: null,
          litigeAdded: 0,
          litigeClaimed: 0,
        },
      },
    };
    render(<DealSummary game={game} room={FIXTURE_ROOM} onReady={vi.fn()} />);
    expect(screen.getByText('Dedans !').closest('[data-chuted]')).toHaveAttribute(
      'data-chuted',
      'true',
    );
  });
});

describe('<DealSummary> — le capot', () => {
  it('joue le bruitage du capot', () => {
    const game = {
      ...FIXTURE_GAME,
      deal: {
        ...FIXTURE_GAME.deal,
        phase: 'over' as const,
        result: {
          kind: 'capot-takers' as const,
          dealer: 3 as const,
          taker: 0 as const,
          trump: 'S' as const,
          raw: [252, 0] as [number, number],
          scored: [252, 0] as [number, number],
          totals: [432, 140] as [number, number],
          tricksWon: [8, 0] as [number, number],
          beloteTeam: null,
          litigeAdded: 0,
          litigeClaimed: 0,
        },
      },
    };
    render(<DealSummary game={game} room={FIXTURE_ROOM} onReady={vi.fn()} />);
    expect(capot).toHaveBeenCalled();
  });
});

describe('wantsDealSummary — donne blanche', () => {
  const blanche = { ...FIXTURE_GAME.deal, phase: 'over' as const, result: { kind: 'no-bid' } };
  it('ne récapitule pas une donne blanche : le serveur redonne seul', () => {
    expect(
      wantsDealSummary({ ...blanche, turnUp: { card: 'JH', holder: null } } as never),
    ).toBe(false);
  });
  it('garde le récapitulatif avec un ancien serveur, qui attend qu’on clique', () => {
    expect(wantsDealSummary(blanche as never)).toBe(true);
  });
  it('récapitule une donne jouée', () => {
    expect(
      wantsDealSummary({ ...blanche, result: { kind: 'success' }, turnUp: { card: 'JH', holder: 1 } } as never),
    ).toBe(true);
  });
});
