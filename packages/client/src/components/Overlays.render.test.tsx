import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { FIXTURE_GAME, FIXTURE_ROOM } from '../test/fixtures.js';
import { GameOver } from './Overlays.js';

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
