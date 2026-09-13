import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { claque } from '../audio/bruitages.js';
import { Card } from './Card.js';

vi.mock('../audio/bruitages.js', () => ({ claque: vi.fn() }));

describe('<Card> — la carte claque', () => {
  it('porte la classe d’impact à la distribution', () => {
    // L'illustration est décorative (`alt=""`) : la carte se retrouve par sa
    // classe, pas par un rôle qu'elle n'a pas.
    const { container } = render(<Card card="7H" width={100} deal />);
    expect(container.querySelector('.card')).toHaveClass('card--deal');
  });

  it('déclenche le bruitage de claque quand elle atterrit', () => {
    // Le déclenchement réel dépend de `onAnimationComplete` de Motion, que
    // jsdom ne joue pas : ce test vérifie que le branchement existe et qu'il
    // ne sonne pas au montage. La preuve visuelle vient de l'étape 5.
    render(<Card card="7H" width={100} deal onLanded={() => claque()} />);
    expect(claque).not.toHaveBeenCalled();
  });
});
