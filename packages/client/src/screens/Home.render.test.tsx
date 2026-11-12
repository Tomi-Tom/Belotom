import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Home } from './Home.js';

describe('<Home>', () => {
  it('propose 501 points par défaut, pas 1000', () => {
    render(<Home initialCode="" />);
    const selected = screen.getByRole('button', { name: '501' });
    expect(selected).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: '1000' })).toHaveAttribute('aria-pressed', 'false');
  });
  /*
   * `<Field>` rend un `<label>`. C'est juste au-dessus d'un champ unique, et
   * faux au-dessus de quatre boutons : le navigateur accroche l'intitulé au
   * premier d'entre eux, et le premier choix de score s'annonce « PARTIE EN
   * 501 1000 2000 » au lieu de « 301 » — mesuré dans Chrome comme dans jsdom.
   * Un groupe de boutons se nomme avec `role="group"`, pas avec un `<label>`.
   */
  it('nomme chaque choix de score par son chiffre, pas par l’intitulé du groupe', () => {
    render(<Home initialCode="" />);
    for (const score of ['301', '501', '1000', '2000']) {
      expect(screen.getByRole('button', { name: score })).toBeInTheDocument();
    }
  });
  it('nomme le groupe des scores une fois, autour des quatre boutons', () => {
    render(<Home initialCode="" />);
    const groupe = screen.getByRole('group', { name: /partie en/i });
    expect(groupe.querySelectorAll('button')).toHaveLength(4);
    expect(screen.getByRole('button', { name: '301' }).closest('label')).toBeNull();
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
