import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { annonce } from '../audio/bruitages.js';
import { SeatPanel } from './SeatPanel.js';

vi.mock('../audio/bruitages.js', () => ({ annonce: vi.fn() }));

describe('<SeatPanel> — annonce du contrat', () => {
  it('joue le bruitage d’annonce quand isTaker devient vrai', () => {
    render(
      <SeatPanel
        seat={0}
        mySeat={0}
        position="bottom"
        player={undefined}
        cardCount={8}
        isTurn={false}
        isTaker
        trump="H"
        backWidth={40}
        deadline={null}
        turnDurationMs={45_000}
        dealOrder={0}
        dealKey={1}
        isDealer={false}
        firstSpeaker={false}
        beloteHere={false}
      />,
    );
    expect(annonce).toHaveBeenCalled();
  });
});
