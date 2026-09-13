import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { FIXTURE_ROOM } from '../test/fixtures.js';
import { TurnBanner } from './TurnBanner.js';

describe('<TurnBanner> — sans pastille centrale', () => {
  it('n’affiche plus « Au tour de » au centre : le siège actif porte l’indication', () => {
    render(
      <TurnBanner
        turn={1}
        mySeat={0}
        players={FIXTURE_ROOM.players}
        active
        bidding={false}
        deadline={null}
        turnDurationMs={45_000}
      />,
    );
    // L'information reste annoncée aux lecteurs d'écran : c'est le doublon
    // visuel qui part, pas le texte.
    expect(screen.getByText(/Au tour de/i)).toHaveClass('sr-only');
  });
});
