import { describe, expect, it } from 'vitest';

import { settleDeal, type DealTally } from './scoring.js';
import type { ByTeam } from './types.js';

/** Donne dont l'équipe 0 est preneuse, sans belote ni litige en attente. */
function tally(overrides: Partial<DealTally> = {}): DealTally {
  return {
    takerTeam: 0,
    cardPoints: [82, 70],
    tricksWon: [4, 4],
    lastTrickWinner: 0,
    beloteTeam: null,
    litigePot: 0,
    ...overrides,
  };
}

describe('settleDeal — contrat réussi et chuté', () => {
  it('fait marquer à chaque équipe son total quand le contrat passe', () => {
    // 82 + 10 de der = 92 contre 70.
    const result = settleDeal(tally());
    expect(result.kind).toBe('success');
    expect(result.raw).toEqual<ByTeam<number>>([92, 70]);
    expect(result.scored).toEqual<ByTeam<number>>([92, 70]);
  });

  it('donne 162 à la défense quand le preneur chute', () => {
    const result = settleDeal(tally({ cardPoints: [60, 92], lastTrickWinner: 1 }));
    expect(result.kind).toBe('fail');
    expect(result.scored).toEqual<ByTeam<number>>([0, 162]);
  });

  it('ne se contente pas du seuil de 82 quand une belote entre en jeu', () => {
    // 82 points de cartes + 10 de der = 92 pour le preneur, mais la défense
    // marque 70 + 20 de belote = 90… le contrat passe de justesse.
    const gagne = settleDeal(tally({ beloteTeam: 1 }));
    expect(gagne.kind).toBe('success');
    // Avec 80 points de cartes le preneur tombe à 90 contre 92 : il chute,
    // alors qu'il a « fait plus de 82 ».
    const chute = settleDeal(tally({ cardPoints: [80, 72], beloteTeam: 1 }));
    expect(chute.kind).toBe('fail');
    expect(chute.scored).toEqual<ByTeam<number>>([0, 182]);
  });

  it('laisse sa belote au preneur qui chute', () => {
    const result = settleDeal(tally({ cardPoints: [40, 112], lastTrickWinner: 1, beloteTeam: 0 }));
    expect(result.kind).toBe('fail');
    expect(result.scored).toEqual<ByTeam<number>>([20, 162]);
  });
});

describe('settleDeal — litige', () => {
  it('met les points du preneur en cagnotte à égalité parfaite', () => {
    // 71 + 10 de der = 81 partout.
    const result = settleDeal(tally({ cardPoints: [71, 81], lastTrickWinner: 0 }));
    expect(result.kind).toBe('tie');
    expect(result.raw).toEqual<ByTeam<number>>([81, 81]);
    expect(result.scored).toEqual<ByTeam<number>>([0, 81]);
    expect(result.litigeAdded).toBe(81);
  });

  it('marque immédiatement la belote du preneur et n’envoie que le reste en cagnotte', () => {
    // 61 + 10 + 20 = 91 pour le preneur, 91 pour la défense.
    const result = settleDeal(tally({ cardPoints: [61, 91], beloteTeam: 0 }));
    expect(result.kind).toBe('tie');
    expect(result.scored).toEqual<ByTeam<number>>([20, 91]);
    expect(result.litigeAdded).toBe(71);
  });

  it('verse la cagnotte au vainqueur de la donne suivante', () => {
    const gagnee = settleDeal(tally({ litigePot: 81 }));
    expect(gagnee.scored).toEqual<ByTeam<number>>([173, 70]);
    expect(gagnee.litigeClaimed).toBe(81);

    const chutee = settleDeal(tally({ cardPoints: [60, 92], lastTrickWinner: 1, litigePot: 81 }));
    expect(chutee.scored).toEqual<ByTeam<number>>([0, 243]);
    expect(chutee.litigeClaimed).toBe(81);
  });

  it('laisse la cagnotte en attente après un nouveau litige', () => {
    const result = settleDeal(tally({ cardPoints: [71, 81], litigePot: 81 }));
    expect(result.litigeClaimed).toBe(0);
    expect(result.litigeAdded).toBe(81);
  });
});

describe('settleDeal — capot', () => {
  it('donne 252 au preneur qui réalise les huit plis', () => {
    const result = settleDeal(tally({ cardPoints: [152, 0], tricksWon: [8, 0] }));
    expect(result.kind).toBe('capot-takers');
    expect(result.scored).toEqual<ByTeam<number>>([252, 0]);
  });

  it('laisse ses 20 points de belote à l’équipe capotée', () => {
    const result = settleDeal(tally({ cardPoints: [152, 0], tricksWon: [8, 0], beloteTeam: 1 }));
    expect(result.scored).toEqual<ByTeam<number>>([252, 20]);
  });

  it('vaut aussi pour la défense, et c’est alors une chute', () => {
    const result = settleDeal(
      tally({ cardPoints: [0, 152], tricksWon: [0, 8], lastTrickWinner: 1 }),
    );
    expect(result.kind).toBe('capot-defense');
    expect(result.scored).toEqual<ByTeam<number>>([0, 252]);
  });
});

describe('settleDeal — garde-fous', () => {
  it('refuse un décompte de cartes qui ne tombe pas sur 152', () => {
    expect(() => settleDeal(tally({ cardPoints: [80, 70] }))).toThrow(/incohérent/);
  });
});
