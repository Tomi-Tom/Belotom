import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { prise } from '../audio/bruitages.js';
import { SeatPanel } from './SeatPanel.js';

vi.mock('../audio/bruitages.js', () => ({ prise: vi.fn(), distribution: vi.fn(), panDe: () => 0 }));

describe('<SeatPanel> — annonce du contrat', () => {
  // Le jeton posé sonne depuis l'évènement `contract` (voir
  // `audio/declencheurs`) : le siège n'en joue pas un second.
  it('ne joue pas lui-même le son de la prise', () => {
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
    expect(prise).not.toHaveBeenCalled();
  });
});
