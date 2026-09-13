import { describe, expect, it } from 'vitest';

import { factSentence, type DealRecord } from './history.js';

describe('factSentence', () => {
  it('nomme un capot comme le moment décisif', () => {
    const records: DealRecord[] = [
      { dealNumber: 1, taker: 'Denis', trump: 'H', result: 'success', scored: [80, 0] },
      { dealNumber: 2, taker: 'Alice', trump: 'S', result: 'capot-takers', scored: [252, 0] },
    ];
    expect(factSentence(records)).toBe('la donne 2, capot à pique');
  });

  it('rend une phrase neutre sans fait saillant', () => {
    const records: DealRecord[] = [
      { dealNumber: 1, taker: 'Denis', trump: 'H', result: 'success', scored: [80, 20] },
    ];
    expect(factSentence(records)).toBe('une partie sans éclat, et c’est bien aussi');
  });
});
