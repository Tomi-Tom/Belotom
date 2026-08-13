/** Cartes, ordres et valeurs de la belote. */

export const SUITS = ['S', 'H', 'D', 'C'] as const;
export type Suit = (typeof SUITS)[number];

export const RANKS = ['7', '8', '9', 'J', 'Q', 'K', '10', 'A'] as const;
export type Rank = (typeof RANKS)[number];

/** Identifiant compact d'une carte : rang puis couleur (`AS`, `10H`, `JD`…). */
export type Card = `${Rank}${Suit}`;

export const SUIT_LABELS: Record<Suit, string> = {
  S: 'Pique',
  H: 'Coeur',
  D: 'Carreau',
  C: 'Trèfle',
};

export const SUIT_SYMBOLS: Record<Suit, string> = {
  S: '♠',
  H: '♥',
  D: '♦',
  C: '♣',
};

/** Force des cartes à l'atout : V > 9 > A > 10 > R > D > 8 > 7. */
const TRUMP_ORDER: Record<Rank, number> = {
  J: 8,
  '9': 7,
  A: 6,
  '10': 5,
  K: 4,
  Q: 3,
  '8': 2,
  '7': 1,
};

/** Force des cartes hors atout : A > 10 > R > D > V > 9 > 8 > 7. */
const PLAIN_ORDER: Record<Rank, number> = {
  A: 8,
  '10': 7,
  K: 6,
  Q: 5,
  J: 4,
  '9': 3,
  '8': 2,
  '7': 1,
};

/** Points des cartes à l'atout. */
const TRUMP_POINTS: Record<Rank, number> = {
  J: 20,
  '9': 14,
  A: 11,
  '10': 10,
  K: 4,
  Q: 3,
  '8': 0,
  '7': 0,
};

/** Points des cartes hors atout. */
const PLAIN_POINTS: Record<Rank, number> = {
  A: 11,
  '10': 10,
  K: 4,
  Q: 3,
  J: 2,
  '9': 0,
  '8': 0,
  '7': 0,
};

/** Le jeu complet de 32 cartes, dans un ordre stable. */
export const DECK: readonly Card[] = SUITS.flatMap((suit) =>
  RANKS.map((rank) => `${rank}${suit}` as Card),
);

export function suitOf(card: Card): Suit {
  return card[card.length - 1] as Suit;
}

export function rankOf(card: Card): Rank {
  return card.slice(0, -1) as Rank;
}

export function isTrump(card: Card, trump: Suit): boolean {
  return suitOf(card) === trump;
}

/** Force d'une carte au sein de sa propre couleur (jamais comparable entre couleurs). */
export function strengthOf(card: Card, trump: Suit): number {
  return isTrump(card, trump) ? TRUMP_ORDER[rankOf(card)] : PLAIN_ORDER[rankOf(card)];
}

export function pointsOf(card: Card, trump: Suit): number {
  return isTrump(card, trump) ? TRUMP_POINTS[rankOf(card)] : PLAIN_POINTS[rankOf(card)];
}

/** Total des points du jeu, hors 10 de der et hors annonces : 152. */
export const TOTAL_CARD_POINTS = 152;

/** Bonus du dernier pli. */
export const LAST_TRICK_BONUS = 10;

/** Total des points d'une donne ordinaire : 162. */
export const TOTAL_DEAL_POINTS = TOTAL_CARD_POINTS + LAST_TRICK_BONUS;

/** Bonus de belote-rebelote (roi + dame d'atout dans la même main). */
export const BELOTE_BONUS = 20;

/**
 * Tri d'affichage : couleurs regroupées, atout en premier, cartes fortes à
 * gauche. Purement cosmétique, aucune incidence sur les règles.
 */
export function sortHand(hand: readonly Card[], trump: Suit | null): Card[] {
  const suitRank = (suit: Suit): number => {
    if (trump && suit === trump) return -1;
    return SUITS.indexOf(suit);
  };
  const strength = (card: Card): number =>
    trump && suitOf(card) === trump ? TRUMP_ORDER[rankOf(card)] : PLAIN_ORDER[rankOf(card)];
  return [...hand].sort((a, b) => {
    const suitDelta = suitRank(suitOf(a)) - suitRank(suitOf(b));
    if (suitDelta !== 0) return suitDelta;
    return strength(b) - strength(a);
  });
}
