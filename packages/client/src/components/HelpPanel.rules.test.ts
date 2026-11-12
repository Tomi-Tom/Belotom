import { describe, expect, it } from 'vitest';

import { HELP_RULES } from './HelpPanel.js';

const text = (title: RegExp): string =>
  HELP_RULES.find((rule) => title.test(rule.title))?.body ?? '';

describe('règles de l’aide', () => {
  it('explique qu’à l’atout on monte, même sur son partenaire', () => {
    expect(HELP_RULES.some((rule) => /Monter/.test(rule.title))).toBe(true);
    expect(text(/Monter/)).toMatch(/partenaire/);
  });

  it('explique qu’il faut pisser quand on ne peut pas surcouper', () => {
    expect(text(/pisser/i)).toMatch(/plus petit/);
  });

  it('dit que la belote s’annonce à la première carte jouée, la rebelote à la seconde', () => {
    const belote = text(/Belote/);
    expect(belote).toMatch(/première/);
    expect(belote).not.toMatch(/quand les deux cartes sont jouées/);
  });

  it('parle du litige et de la belote qui reste acquise au preneur qui chute', () => {
    const count = text(/décompte/);
    expect(count).toMatch(/litige/i);
    expect(count).toMatch(/162/);
    expect(count).toMatch(/belote/i);
  });
});
