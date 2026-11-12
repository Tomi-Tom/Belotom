import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { CompletedTrick, Seat } from '@belotom/engine';

import { TasDePlis } from './TasDePlis.js';

const pli = (index: number, winner: Seat): CompletedTrick => ({
  index,
  leader: 0,
  winner,
  points: 10,
  cards: [],
});

describe('<TasDePlis>', () => {
  it('range chaque pli devant l’équipe qui l’a gagné, vu depuis sa place', () => {
    // Siège 1 : son équipe est celle des sièges 1 et 3.
    render(
      <TasDePlis
        tricks={[pli(0, 1), pli(1, 0), pli(2, 3), pli(3, 2)]}
        shown={3}
        mySeat={1}
        width={60}
        inset={{ x: 10, bottom: 10 }}
      />,
    );
    expect(screen.getByRole('img', { name: 'Nos plis : 2' })).toBeInTheDocument();
    // Le quatrième pli n'est pas encore rangé : il se lit encore au centre.
    expect(screen.getByRole('img', { name: 'Leurs plis : 1' })).toBeInTheDocument();
  });
});
