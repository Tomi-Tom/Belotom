/** Présentation des cartes : libellés, couleurs et chemins d'assets. */

import { rankOf, suitOf, SUIT_LABELS, SUIT_SYMBOLS, type Card, type Suit } from '@belotom/engine';

import type { DeckTheme } from './identity.js';

export const SUIT_ORDER: readonly Suit[] = ['S', 'H', 'D', 'C'];

/** Rangs tels qu'ils s'écrivent en français sur la carte. */
const RANK_LABELS: Record<string, string> = {
  '7': '7',
  '8': '8',
  '9': '9',
  '10': '10',
  J: 'V',
  Q: 'D',
  K: 'R',
  A: 'A',
};

const RANK_NAMES: Record<string, string> = {
  '7': 'Sept',
  '8': 'Huit',
  '9': 'Neuf',
  '10': 'Dix',
  J: 'Valet',
  Q: 'Dame',
  K: 'Roi',
  A: 'As',
};

export function rankLabel(card: Card): string {
  return RANK_LABELS[rankOf(card)] ?? rankOf(card);
}

export function suitSymbol(suit: Suit): string {
  return SUIT_SYMBOLS[suit];
}

export function suitLabel(suit: Suit): string {
  return SUIT_LABELS[suit];
}

/** Description complète, utilisée pour les lecteurs d'écran. */
export function cardName(card: Card): string {
  return `${RANK_NAMES[rankOf(card)]} de ${SUIT_LABELS[suitOf(card)].toLowerCase()}`;
}

/** Article défini du rang : la dame est féminine, l'as s'élide. */
export function cardArticle(card: Card): string {
  const rank = rankOf(card);
  if (rank === 'Q') return 'la ';
  if (rank === 'A') return 'l’';
  return 'le ';
}

/**
 * Couleur d'encre d'une enseigne. Le jeu « quatre couleurs » distingue les
 * quatre enseignes, ce qui accélère nettement la lecture d'une main.
 */
export function suitColor(suit: Suit, theme: DeckTheme): string {
  if (theme === 'four') {
    return {
      S: 'var(--color-suit-black)',
      H: 'var(--color-suit-red)',
      D: 'var(--color-suit-blue)',
      C: 'var(--color-suit-green)',
    }[suit];
  }
  return suit === 'H' || suit === 'D' ? 'var(--color-suit-red)' : 'var(--color-suit-black)';
}

export function cardImage(card: Card, theme: DeckTheme): string {
  // Le jeu du Bistrot est en SVG : 59 Ko gzip pour les 33 cartes, contre
  // 520 Ko en WebP — le grain du papier y est calculé, pas téléchargé.
  return theme === 'bistrot' ? `/cards/bistrot/${card}.svg` : `/cards/${theme}/${card}.webp`;
}

/** Précharge le jeu courant pour éviter tout pop pendant la distribution. */
export function preloadDeck(theme: DeckTheme, cards: readonly Card[]): void {
  const sources = cards.map((card) => cardImage(card, theme));
  if (theme === 'bistrot') sources.push('/cards/bistrot/back.svg');
  for (const src of sources) {
    const image = new Image();
    image.src = src;
  }
}
