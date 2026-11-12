import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { GameView } from '@belotom/engine';

import { FIXTURE_GAME, FIXTURE_ROOM } from '../test/fixtures.js';
import { Hud } from './Hud.js';

function renderHud(game: GameView = FIXTURE_GAME) {
  return render(
    <Hud
      room={FIXTURE_ROOM}
      game={game}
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

  it('rappelle discrètement où est partie la retourne, même après une reconnexion', () => {
    renderHud({
      ...FIXTURE_GAME,
      deal: { ...FIXTURE_GAME.deal, turnUp: { card: 'JH', holder: 0 } },
    });
    expect(screen.getByText(/retourne/)).toHaveTextContent('retourne V♥ → Chloé');
  });

  it('ne dit rien de la retourne avec un serveur qui ne la transmet pas', () => {
    renderHud();
    expect(screen.queryByText(/retourne/)).toBeNull();
  });
});
