import { describe, expect, it } from 'vitest';

import { progressText } from './hud-text.js';

describe('progressText', () => {
  it('affiche le pli en cours pendant le jeu', () => {
    expect(
      progressText({ dealNumber: 3, trickNumber: 5, phase: 'playing', targetScore: 501, forcedJack: false }),
    ).toEqual({ donne: 'Donne 3', pli: 'pli 5/8', cible: 'jusqu’à 501', valetForce: null });
  });

  it('n’affiche pas de pli hors phase de jeu', () => {
    expect(
      progressText({ dealNumber: 1, trickNumber: 1, phase: 'bidding', targetScore: 501, forcedJack: false }),
    ).toEqual({ donne: 'Donne 1', pli: null, cible: 'jusqu’à 501', valetForce: null });
  });

  it('borne le pli affiché à 8', () => {
    expect(
      progressText({ dealNumber: 1, trickNumber: 9, phase: 'playing', targetScore: 501, forcedJack: false }),
    ).toMatchObject({ pli: 'pli 8/8' });
  });

  it('mentionne le valet forcé quand l’option est active', () => {
    expect(
      progressText({ dealNumber: 1, trickNumber: 1, phase: 'bidding', targetScore: 1000, forcedJack: true }),
    ).toMatchObject({ valetForce: 'valet forcé' });
  });
});
