import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Home } from './Home.js';

describe('<Home>', () => {
  it('propose 501 points par défaut, pas 1000', () => {
    render(<Home initialCode="" />);
    const selected = screen.getByRole('button', { name: '501' });
    expect(selected).toHaveStyle({ background: 'var(--gold)' });
  });
  it('porte un lien vers l’arcade, identifié TBP-001', () => {
    render(<Home initialCode="" />);
    const lien = screen.getByRole('link', { name: /arcade/i });
    expect(lien).toHaveAttribute('href', expect.stringContaining('TBP-001'));
  });
  it('affiche le pitch du jeu, comme la fiche du hub', () => {
    render(<Home initialCode="" />);
    expect(screen.getByText(/quatre habitués finissent leur partie/i)).toBeInTheDocument();
  });
  // Un lien d'invitation collé dans un onglet déjà ouvert ne recharge pas la
  // page : seul le fragment change, `App` le relit et le repasse en propriété.
  // L'écran restait alors sur « créer une table », code vide, alors que
  // l'adresse en nommait une.
  it('bascule en « rejoindre » quand le code arrive après le montage', () => {
    const { rerender } = render(<Home initialCode="" />);
    expect(screen.getByRole('button', { name: 'Créer la table' })).toBeInTheDocument();

    rerender(<Home initialCode="WXYZ" />);
    expect(screen.getByRole('button', { name: 'Rejoindre la table' })).toBeInTheDocument();
    expect(screen.getByLabelText(/code de la table/i)).toHaveValue('WXYZ');
  });
});
