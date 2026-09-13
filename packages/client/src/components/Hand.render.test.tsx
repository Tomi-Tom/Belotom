import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { verre } from '../audio/bruitages.js';
import { Hand } from './Hand.js';

vi.mock('../audio/bruitages.js', () => ({ verre: vi.fn(), claque: vi.fn() }));

describe('<Hand> — Belote et rebelote', () => {
  it('joue le tintement de verre à l’annonce de la belote', () => {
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
    expect(verre).toHaveBeenCalled();
  });
});
