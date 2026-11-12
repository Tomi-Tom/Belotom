import { describe, expect, it } from 'vitest';

import type { Card, PlayedCard, Seat } from '@belotom/engine';

import { refusalReason } from './refusal.js';

/** Un pli écrit comme on le lit : « siège:carte ». */
function pli(...cards: string[]): PlayedCard[] {
  return cards.map((entry) => {
    const [seat, card] = entry.split(':');
    return { seat: Number(seat) as Seat, card: card as Card };
  });
}

describe('refusalReason', () => {
  it('explique qu’il faut pisser quand on ne peut pas surcouper', () => {
    // Atout pique. Un adversaire a coupé du 10 ; le sept ne passe pas dessus,
    // mais il faut tout de même le jouer.
    const reason = refusalReason(pli('0:KH', '1:10S'), ['7S', 'AD'], 'S', 2, 'AD');
    expect(reason).toMatch(/pisser/);
    expect(reason).toMatch(/ne pouvez pas monter/);
  });

  it('demande de surcouper quand on le peut', () => {
    const reason = refusalReason(pli('0:KH', '1:10S'), ['JS', '7S', 'AD'], 'S', 2, '7S');
    expect(reason).toMatch(/surcouper/);
  });

  it('rappelle qu’à l’atout on monte, même sur son partenaire', () => {
    // Le partenaire (siège 0) mène à l'atout ; on a plus fort, il faut le mettre.
    const reason = refusalReason(pli('0:10S'), ['JS', '7S'], 'S', 2, '7S');
    expect(reason).toMatch(/partenaire/);
  });

  it('demande de couper quand personne n’a coupé', () => {
    const reason = refusalReason(pli('0:KH', '1:AH'), ['7S', 'AD'], 'S', 2, 'AD');
    expect(reason).toMatch(/il faut couper/);
  });
});
