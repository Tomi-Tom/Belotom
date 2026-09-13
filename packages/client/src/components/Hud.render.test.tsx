import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { FIXTURE_GAME, FIXTURE_ROOM } from '../test/fixtures.js';
import { Hud } from './Hud.js';

function renderHud() {
  return render(
    <Hud
      room={FIXTURE_ROOM}
      game={FIXTURE_GAME}
      compact={false}
      ultraCompact={false}
      onLeave={vi.fn()}
      onAway={vi.fn()}
    />,
  );
}

describe('<Hud>', () => {
  it('affiche la donne en cours, le pli, et l’atout pris', () => {
    renderHud();
    // La donne et le pli partagent un même nœud de texte : « Donne 3 · pli 5/8 ».
    expect(screen.getByText(/Donne 3/)).toHaveTextContent('pli 5/8');
    // L'atout existe deux fois : la phrase lue par un lecteur d'écran, et le
    // libellé visible. Les textes exacts ne visent que le second.
    expect(screen.getByText('Atout Cœur, pris par Chloé')).toBeInTheDocument();
    expect(screen.getByText('Cœur')).toBeInTheDocument();
    expect(screen.getByText('pris par Chloé')).toBeInTheDocument();
  });

  it('affiche le code de la table', () => {
    renderHud();
    expect(screen.getByText('ABCD')).toBeInTheDocument();
  });
  it('porte un bouton de volume', () => {
    renderHud();
    expect(screen.getByRole('button', { name: /son|volume/i })).toBeInTheDocument();
  });
  it('n’affiche plus d’émoji système pour la pause', () => {
    renderHud();
    const pause = screen.getByRole('button', { name: /m’absenter/i });
    expect(pause.textContent).not.toContain('⏸');
  });
});
