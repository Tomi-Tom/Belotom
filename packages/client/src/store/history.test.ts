import { describe, expect, it } from 'vitest';

import { factRecord, factSentence, type DealRecord } from './history.js';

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

describe('factRecord', () => {
  it('désigne la ligne à entourer sur l’addition', () => {
    const records: DealRecord[] = [
      { dealNumber: 1, taker: 'Denis', trump: 'H', result: 'success', scored: [90, 72] },
      { dealNumber: 2, taker: 'Alice', trump: 'S', result: 'fail', scored: [0, 162] },
    ];
    expect(factRecord(records)).toEqual({ record: records[1], kind: 'bascule' });
    expect(factRecord(records.slice(0, 1))).toBeNull();
  });
});
