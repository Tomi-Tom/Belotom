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

/**
 * Le jeu du Bistrot, tiré une fois en image.
 *
 * Il voyage en SVG (59 Ko gzip pour les 33 cartes, contre 520 Ko en WebP),
 * mais un SVG dans un `<img>` est re-rastérisé à chaque nouvelle taille — et
 * une carte qui vole change de taille à chaque image. Avec le grain de papier
 * (`feTurbulence`) de chaque carte, cela coûtait des images de 130 ms pendant
 * les vols, CPU ralenti ×4 (49,7 i/s contre 59,8 avec le jeu WebP). On tire
 * donc chaque carte une fois, au repos, en bitmap de 340 px : le navigateur
 * ne fait plus que la mettre à l'échelle.
 */
const tirages = new Map<string, string>();
let tirageLance = false;

export function cardImage(card: Card, theme: DeckTheme): string {
  if (theme === 'bistrot') return tirages.get(card) ?? `/cards/bistrot/${card}.svg`;
  return `/cards/${theme}/${card}.webp`;
}

async function tirer(src: string): Promise<string | null> {
  const image = new Image();
  image.src = src;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = 340;
  canvas.height = 483;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.9));
  return blob ? URL.createObjectURL(blob) : null;
}

/** Tire le jeu du Bistrot carte par carte, entre deux images, sans rien bloquer. */
async function tirerBistrot(cards: readonly Card[]): Promise<void> {
  if (tirageLance || typeof document === 'undefined' || /jsdom/i.test(navigator.userAgent)) return;
  tirageLance = true;
  const repos = () =>
    new Promise<void>((resolve) =>
      'requestIdleCallback' in window
        ? window.requestIdleCallback(() => resolve(), { timeout: 300 })
        : setTimeout(resolve, 16),
    );
  try {
    const dos = await tirer('/cards/bistrot/back.svg');
    if (dos) document.documentElement.style.setProperty('--dos-bistrot', `url(${dos})`);
    for (const card of cards) {
      await repos();
      const url = await tirer(`/cards/bistrot/${card}.svg`);
      if (url) tirages.set(card, url);
    }
  } catch {
    // Le SVG reste en place : plus lent en vol, mais juste.
  }
}

/** Précharge le jeu courant pour éviter tout pop pendant la distribution. */
export function preloadDeck(theme: DeckTheme, cards: readonly Card[]): void {
  const sources = cards.map((card) => cardImage(card, theme));
  if (theme === 'bistrot') sources.push('/cards/bistrot/back.svg');
  for (const src of sources) {
    const image = new Image();
    image.src = src;
  }
  if (theme === 'bistrot') void tirerBistrot(cards);
}
