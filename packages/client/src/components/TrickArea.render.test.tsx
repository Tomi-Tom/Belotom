import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { TrickArea } from './TrickArea.js';

vi.mock('../audio/bruitages.js', () => ({ ramasse: vi.fn() }));

describe('<TrickArea> — ramassage', () => {
  it('porte data-collecting quand un gagnant est désigné', () => {
    render(
      <TrickArea
        cards={[]}
        mySeat={0}
        trump="H"
        width={100}
        dealKey={1}
        winner={2}
        winnerPoints={18}
        containerWidth={400}
        containerHeight={400}
      />,
    );
    expect(screen.getByLabelText('Pli en cours')).toHaveAttribute('data-collecting', 'true');
  });
});
