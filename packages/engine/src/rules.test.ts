import { describe, expect, it } from 'vitest';

import type { Card } from './cards.js';
import { legalMoves, masterIndex, trickPoints, trickWinner, type PlayedCard, type Seat } from './rules.js';

/** Petit helper : `pli('0:AS', '1:7S')` = le siège 0 entame de l'as de pique. */
function pli(...entries: string[]): PlayedCard[] {
  return entries.map((entry) => {
    const [seat, card] = entry.split(':') as [string, Card];
    return { seat: Number(seat) as Seat, card };
  });
}

describe('masterIndex / trickWinner', () => {
  it('donne le pli à la plus forte carte de la couleur demandée', () => {
    const trick = pli('0:7H', '1:KH', '2:AH', '3:10H');
    expect(trickWinner(trick, 'S')).toBe(2);
  });

  it('ignore les cartes des autres couleurs qui ne sont pas de l’atout', () => {
    const trick = pli('0:7H', '1:AD', '2:8H', '3:AC');
    expect(trickWinner(trick, 'S')).toBe(2);
  });

  it('donne le pli à la coupe, même sur un as maître', () => {
    const trick = pli('0:AH', '1:7S', '2:10H', '3:KH');
    expect(trickWinner(trick, 'S')).toBe(1);
  });

  it('donne le pli à la surcoupe', () => {
    const trick = pli('0:AH', '1:7S', '2:8S', '3:KH');
    expect(trickWinner(trick, 'S')).toBe(2);
  });

  it('applique l’ordre de l’atout : valet puis 9 puis as', () => {
    const trick = pli('0:AS', '1:9S', '2:JS', '3:10S');
    expect(trickWinner(trick, 'S')).toBe(2);
    expect(masterIndex(pli('0:AS', '1:9S'), 'S')).toBe(1);
  });

  it('compte les points du pli, atout compris', () => {
    // Valet d’atout 20 + 9 d’atout 14 + as hors atout 11 + 10 hors atout 10.
    expect(trickPoints(pli('0:JS', '1:9S', '2:AH', '3:10H'), 'S')).toBe(55);
    // Le valet hors atout ne vaut que 2, le 9 hors atout 0.
    expect(trickPoints(pli('0:JH', '1:9H', '2:8C', '3:7D'), 'S')).toBe(2);
  });
});

describe('legalMoves — entame', () => {
  it('laisse jouer n’importe quelle carte à l’entame', () => {
    const hand: Card[] = ['AS', '7H', 'KD'];
    expect(legalMoves(hand, [], 'S', 0)).toEqual(hand);
  });
});

describe('legalMoves — obligation de fournir', () => {
  it('oblige à fournir la couleur demandée', () => {
    const hand: Card[] = ['AH', '7H', 'KD', '8S'];
    expect(legalMoves(hand, pli('0:10H'), 'S', 1)).toEqual(['AH', '7H']);
  });

  it('n’impose pas de monter dans une couleur ordinaire', () => {
    const hand: Card[] = ['7H', '8H'];
    expect(legalMoves(hand, pli('0:AH'), 'S', 1)).toEqual(['7H', '8H']);
  });
});

describe('legalMoves — atout demandé', () => {
  it('oblige à monter au-dessus du plus fort atout posé', () => {
    // Le valet (20) et le 9 (14) dominent l’as (11) à l’atout.
    const hand: Card[] = ['7S', 'JS', 'QS', 'AS'];
    expect(legalMoves(hand, pli('0:9S'), 'S', 1)).toEqual(['JS']);
  });

  it('autorise n’importe quel atout si l’on ne peut pas monter', () => {
    const hand: Card[] = ['7S', 'QS', '8S'];
    expect(legalMoves(hand, pli('0:JS'), 'S', 1)).toEqual(['7S', 'QS', '8S']);
  });

  it('libère le joueur qui n’a plus d’atout', () => {
    const hand: Card[] = ['AH', 'KD'];
    expect(legalMoves(hand, pli('0:JS'), 'S', 1)).toEqual(['AH', 'KD']);
  });

  it('oblige à monter même si le partenaire est maître à l’atout', () => {
    // Siège 3, partenaire siège 1 : l’obligation de monter prime.
    const hand: Card[] = ['7S', 'JS'];
    const trick = pli('0:8S', '1:AS', '2:QS');
    expect(legalMoves(hand, trick, 'S', 3)).toEqual(['JS']);
  });
});

describe('legalMoves — renonce et coupe', () => {
  it('oblige à couper quand on ne peut pas fournir', () => {
    const hand: Card[] = ['AD', '7S', '8C'];
    expect(legalMoves(hand, pli('0:AH'), 'S', 1)).toEqual(['7S']);
  });

  it('laisse se défausser quand le partenaire est maître', () => {
    const hand: Card[] = ['AD', '7S', '8C'];
    // Siège 3 : le siège 1 (partenaire) est maître avec l’as de coeur.
    const trick = pli('0:7H', '1:AH', '2:8H');
    expect(legalMoves(hand, trick, 'S', 3)).toEqual(['AD', '7S', '8C']);
  });

  it('oblige à couper quand c’est un adversaire qui est maître', () => {
    const hand: Card[] = ['AD', '7S', '8C'];
    const trick = pli('0:7H', '1:8H', '2:AH');
    expect(legalMoves(hand, trick, 'S', 3)).toEqual(['7S']);
  });

  it('oblige à surcouper si on le peut', () => {
    const hand: Card[] = ['AD', '7S', 'JS', '9S'];
    // Le siège 1 a coupé du 8 d’atout : il faut passer au-dessus.
    const trick = pli('0:AH', '1:8S');
    expect(legalMoves(hand, trick, 'S', 2)).toEqual(['JS', '9S']);
  });

  it('libère le joueur qui ne peut pas surcouper (pas de sous-coupe forcée)', () => {
    const hand: Card[] = ['AD', '7S', '8C'];
    const trick = pli('0:AH', '1:JS');
    expect(legalMoves(hand, trick, 'S', 2)).toEqual(['AD', '7S', '8C']);
  });

  it('n’impose rien au joueur sans couleur demandée ni atout', () => {
    const hand: Card[] = ['AD', '8C'];
    expect(legalMoves(hand, pli('0:AH'), 'S', 1)).toEqual(['AD', '8C']);
  });

  it('oblige à jouer atout quand il ne reste que de l’atout', () => {
    const hand: Card[] = ['7S', '8S'];
    expect(legalMoves(hand, pli('0:AH'), 'S', 1)).toEqual(['7S', '8S']);
  });
});
