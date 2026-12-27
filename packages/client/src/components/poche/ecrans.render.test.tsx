import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useStore } from '../../lib/store.js';
import { Home } from '../../screens/Home.js';
import { Lobby } from '../../screens/Lobby.js';
import { FIXTURE_ROOM } from '../../test/fixtures.js';

/** Met l'écran dans la main : seule la requête du téléphone répond oui. */
beforeEach(() => {
  vi.stubGlobal('matchMedia', (media: string) => ({
    matches: media.includes('pointer: coarse'),
    media,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
});
afterEach(() => vi.unstubAllGlobals());

describe('l’accueil du téléphone', () => {
  it('montre le nom et l’action, et replie les réglages', () => {
    render(<Home initialCode="" />);
    expect(screen.getByLabelText('Votre pseudo')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Créer la table' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: '1000' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /partie en 501/i }));
    fireEvent.click(screen.getByRole('button', { name: '1000' }));
    expect(screen.getByRole('button', { name: /partie en 1000/i })).toBeInTheDocument();
  });

  it('n’ouvre pas le clavier tout seul', () => {
    render(<Home initialCode="" />);
    expect(screen.getByLabelText('Votre pseudo')).not.toHaveFocus();
  });

  it('mène au champ qui manque au lieu d’un bouton éteint', () => {
    render(<Home initialCode="" />);
    fireEvent.change(screen.getByLabelText('Votre pseudo'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Créer la table' }));
    expect(screen.getByLabelText('Votre pseudo')).toHaveFocus();
  });

  it('nettoie le code tapé et ouvre une invitation du bon côté', () => {
    render(<Home initialCode="WXYZ" />);
    expect(screen.getByRole('button', { name: 'Rejoindre la table' })).toBeInTheDocument();
    const code = screen.getByLabelText(/on vous attend/i);
    expect(code).toHaveValue('WXYZ');
    fireEvent.change(code, { target: { value: 'ab-c 2z' } });
    expect(code).toHaveValue('ABC2');
  });

  it('garde le lien vers l’arcade', () => {
    render(<Home initialCode="" />);
    expect(screen.getByRole('link', { name: /arcade/i })).toHaveAttribute('href', expect.stringContaining('TBP-001'));
  });
});

describe('le salon du téléphone', () => {
  const salon = { ...FIXTURE_ROOM, status: 'lobby' as const };

  it('place chacun comme à table, moi en bas', () => {
    useStore.getState().setPlayerId('p1');
    const { container } = render(<Lobby room={salon} />);
    const place = (nom: string) =>
      [...container.querySelectorAll('.place-poche')].find((p) => p.textContent?.includes(nom))?.className;
    expect(place('Denis')).toContain('--bottom');
    expect(place('Alice')).toContain('--left');
  });

  it('donne à l’hôte de quoi lancer, et aux autres de quoi patienter', () => {
    useStore.getState().setPlayerId('p0');
    const { unmount } = render(<Lobby room={salon} />);
    expect(screen.getByRole('button', { name: 'Lancer la partie' })).toBeInTheDocument();
    unmount();
    useStore.getState().setPlayerId('p1');
    render(<Lobby room={salon} />);
    expect(screen.queryByRole('button', { name: 'Lancer la partie' })).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent(/l’hôte peut lancer/i);
  });

  it('propose de s’asseoir ou de mettre un robot sur une place libre', () => {
    useStore.getState().setPlayerId('p0');
    render(<Lobby room={{ ...salon, players: salon.players.filter((p) => p.seat !== 3) }} />);
    fireEvent.click(screen.getByRole('button', { name: /place libre/i }));
    expect(screen.getByRole('button', { name: /s’asseoir ici/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /y mettre un robot/i })).toBeInTheDocument();
  });
});
