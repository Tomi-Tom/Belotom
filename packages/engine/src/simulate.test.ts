import { describe, expect, it } from 'vitest';

import { averageDealsToReach } from './simulate.js';

describe('averageDealsToReach', () => {
  it('prend environ douze donnes pour atteindre 1000 points, comme la partie jouée par l’audit', () => {
    const avg = averageDealsToReach(1000, 200, 20260908);
    // La partie auditée a pris 12 donnes ; la simulation, sur 200 parties,
    // doit tomber dans un intervalle large mais révélateur : entre 8 et 16.
    expect(avg).toBeGreaterThan(8);
    expect(avg).toBeLessThan(16);
  });

  it('prend à peu près moitié moins de donnes pour 501 que pour 1000', () => {
    const deals1000 = averageDealsToReach(1000, 200, 1);
    const deals501 = averageDealsToReach(501, 200, 1);
    expect(deals501).toBeLessThan(deals1000 * 0.7);
    expect(deals501).toBeGreaterThan(deals1000 * 0.35);
  });
});
