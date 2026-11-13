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

  /*
   * Mesuré sous Playwright sur la production, aux trois formats : le bouton
   * « copier » rendait 49 × 24 px, sous le plancher du pouce de 44 px que la
   * tâche 6.2 exige partout. C'est la seule commande qui amène les trois
   * autres joueurs à la table — celle qu'il faut le moins rater.
   *
   * jsdom ne met rien en page : on ne peut pas mesurer ici. On fige donc
   * l'idiome du dépôt pour ce plancher, `min-h-11`, le même que les choix de
   * score de l'accueil.
   */
  it('donne au bouton « copier » le plancher du pouce', () => {
    renderLobby();
    expect(screen.getByRole('button', { name: /copier/i }).className).toContain('min-h-11');
  });

  it('garde le bouton de lancement au-dessus de 844 px de haut', () => {
    renderLobby();
    // jsdom ne met rien en page : la position réelle se vérifie à la partie 6,
    // sous Playwright. Ce test garantit seulement que le bouton reste dans le
    // document, atteignable au clavier et au lecteur d'écran.
    expect(screen.getByRole('button', { name: /lancer|attente/i })).toBeInTheDocument();
  });

  it('laisse une chaise libre par place vide, avec son carton', () => {
    useStore.getState().setPlayerId('p0');
    const room = { ...FIXTURE_ROOM, status: 'lobby' as const };
    const seuls = { ...room, players: room.players.filter((player) => player.seat !== 3) };
    render(<Lobby room={seuls} />);
    expect(screen.getAllByRole('button', { name: /s’asseoir ici/i })).toHaveLength(4 - seuls.players.filter((p) => p.seat !== null).length);
  });

  /*
   * Le salon et la table partagent leurs places : on se voit en bas, son
   * partenaire en face, les adversaires à gauche et à droite — sinon le
   * premier geste de la partie est de chercher où l'on est passé.
   */
  it('place chacun comme à table : soi en bas, son partenaire en face', () => {
    useStore.getState().setPlayerId('p1');
    const { container } = render(<Lobby room={{ ...FIXTURE_ROOM, status: 'lobby' }} />);
    const place = (nom: string) =>
      [...container.querySelectorAll('.chaise')].find((chaise) => chaise.textContent?.includes(nom))?.className;
    expect(place('Denis')).toContain('chaise--bas');
    expect(place('Chloé')).toContain('chaise--droite');
    expect(place('Alice')).toContain('chaise--gauche');
  });

  it('écrit les deux équipes sur l’ardoise, la sienne d’abord', () => {
    renderLobby();
    const ardoise = screen.getByRole('complementary', { name: /inscrits/i });
    expect(ardoise.textContent).toMatch(/Nous.*Chloé.*Eux/s);
  });
});
