import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { PlayedCard } from '@belotom/engine';

import { TrickArea } from './TrickArea.js';

vi.mock('../audio/bruitages.js', () => ({ carteJouee: vi.fn(), panDe: () => 0 }));

const pli: PlayedCard[] = [
  { seat: 1, card: '7H' },
  { seat: 2, card: 'AH' },
  { seat: 3, card: '8H' },
  { seat: 0, card: '9H' },
];

const props = {
  cards: pli,
  mySeat: 0 as const,
  trump: 'S' as const,
  width: 100,
  dealKey: 1,
  winnerPoints: 18,
  containerWidth: 400,
  containerHeight: 400,
};

describe('<TrickArea> — le pli en trois temps', () => {
  it('pose la quatrième carte sans rien ramasser', () => {
    render(<TrickArea {...props} winner={null} phase="land" />);
    expect(screen.getByLabelText('Pli en cours')).not.toHaveAttribute('data-collecting');
    expect(screen.queryByText('+18')).toBeNull();
  });

  it('laisse le pli immobile pendant la lecture, carte maîtresse devant', () => {
    render(<TrickArea {...props} winner={2} phase="read" />);
    const zone = screen.getByLabelText('Pli en cours');
    expect(zone).not.toHaveAttribute('data-collecting');
    expect(screen.queryByText('+18')).toBeNull();
    // La couche de l'as, gagnant, passe au-dessus de la dernière posée.
    const couche = (carte: string) =>
      Number(zone.querySelector<HTMLElement>(`[data-trick-card="${carte}"]`)!.parentElement!.style.zIndex);
    expect(couche('AH')).toBeGreaterThan(couche('9H'));
  });

  it('regroupe le pli et envoie les points au gagnant ensuite', () => {
    render(<TrickArea {...props} winner={2} phase="gather" />);
    expect(screen.getByLabelText('Pli en cours')).toHaveAttribute('data-collecting', 'true');
    expect(screen.getByText('+18')).toBeInTheDocument();
  });
});

describe('<TrickArea> — dix de der', () => {
  it('annonce « +10 de der » au dernier pli, pendant la lecture', () => {
    render(<TrickArea {...props} winner={2} phase="read" lastTrickBonus />);
    expect(screen.getByText('+10 de der')).toBeInTheDocument();
  });
  it('ne l’annonce pas sur un pli ordinaire', () => {
    render(<TrickArea {...props} winner={2} phase="read" />);
    expect(screen.queryByText('+10 de der')).toBeNull();
  });
  it('ne l’annonce pas tant que la carte n’est pas posée', () => {
    render(<TrickArea {...props} winner={null} phase="land" lastTrickBonus />);
    expect(screen.queryByText('+10 de der')).toBeNull();
  });
});
