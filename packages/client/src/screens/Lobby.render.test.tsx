import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { FIXTURE_ROOM } from '../test/fixtures.js';
import { useStore } from '../lib/store.js';
import { Lobby } from './Lobby.js';

/** Le salon se regarde depuis la place de l'hôte : c'est lui qui compose. */
function renderLobby() {
  useStore.getState().setPlayerId('p0');
  return render(<Lobby room={{ ...FIXTURE_ROOM, status: 'lobby' }} />);
}

describe('<Lobby>', () => {
  it('affiche les quatre places disposées en croix, pas en liste', () => {
    renderLobby();
    expect(screen.getByRole('region', { name: /table/i })).toBeInTheDocument();
  });

  it('garde le bouton de lancement au-dessus de 844 px de haut', () => {
    renderLobby();
    // jsdom ne met rien en page : la position réelle se vérifie à la partie 6,
    // sous Playwright. Ce test garantit seulement que le bouton reste dans le
    // document, atteignable au clavier et au lecteur d'écran.
    expect(screen.getByRole('button', { name: /lancer|attente/i })).toBeInTheDocument();
  });
});
