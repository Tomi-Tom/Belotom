import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { belote } from '../audio/bruitages.js';
import { Hand } from './Hand.js';

vi.mock('../audio/bruitages.js', () => ({ belote: vi.fn(), distribution: vi.fn() }));

describe('<Hand> — Belote et rebelote', () => {
  // Les verres tintent depuis l'évènement du moteur, pour tous les joueurs
  // (voir `audio/declencheurs`) : la main n'y ajoute pas un second tintement.
  it('ne tinte pas elle-même à l’annonce de la belote', () => {
    render(
      <Hand
        idle
        cards={['KH', 'QH']}
        playable={[]}
        trump="H"
        previewSuit={null}
        width={100}
        step={70}
        fanSpread={30}
        coarse={false}
        dealKey={1}
        dealOrder={0}
        myTurn={false}
        onPlay={vi.fn()}
        onRefuse={vi.fn()}
        beloteAnnounced
      />,
    );
    expect(belote).not.toHaveBeenCalled();
  });
});
