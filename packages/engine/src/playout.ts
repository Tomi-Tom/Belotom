/**
 * Donnes imaginaires et parties rapides.
 *
 * Le robot ne voit que sa main. Pour choisir, il se raconte des donnes
 * plausibles — une répartition des cartes invisibles compatible avec tout ce
 * qu'il a observé — puis il joue chacune jusqu'au bout, à toute vitesse, et
 * regarde combien de points il y marque. Une carte qui rapporte dans beaucoup
 * de mondes possibles est un bon coup dans le monde réel.
 *
 * C'est la méthode habituelle des jeux de plis : elle ne raisonne pas, elle
 * essaie. Ce fichier fournit les deux briques nécessaires — tirer une donne
 * compatible, et la jouer sans réfléchir mais sans bêtise.
 */

import {
  pointsOf,
  strengthOf,
  suitOf,
  DECK,
  LAST_TRICK_BONUS,
  type Card,
  type Suit,
} from './cards.js';
import {
  legalMoves,
  masterIndex,
  nextSeat,
  partnerOf,
  teamOf,
  trickPoints,
  trickWinner,
  type PlayedCard,
  type Seat,
} from './rules.js';
import type { BySeat, ByTeam, Rng } from './types.js';

/** Une donne imaginaire, prête à être jouée jusqu'à son terme. */
export interface Playout {
  trump: Suit;
  hands: BySeat<Card[]>;
  /** Cartes déjà posées sur le pli en cours. */
  trick: PlayedCard[];
  turn: Seat;
  /** Rang du pli en cours, de 1 à 8 : le huitième vaut dix points de plus. */
  trickNumber: number;
}

/** Ce qu'il faut savoir pour tirer une donne compatible avec l'observé. */
export interface Constraints {
  trump: Suit;
  /** Cartes dont on sait qu'elles ne sont plus dans une main inconnue. */
  seen: ReadonlySet<Card>;
  /** Nombre de cartes restant à chaque siège. */
  counts: BySeat<number>;
  /** Couleurs dont un siège s'est montré dépourvu. */
  voids: BySeat<ReadonlySet<Suit>>;
  /** Siège du robot, dont la main est connue et ne se tire pas. */
  me: Seat;
  hand: readonly Card[];
  /**
   * Cartes dont on sait exactement qui les tient, sans qu'elles soient tombées :
   * la retourne chez le preneur, la carte sœur de la belote annoncée.
   */
  placed?: ReadonlyArray<{ seat: Seat; card: Card }>;
}

/** Tentatives de tirage avant d'abandonner les contraintes de coupe. */
const SAMPLING_ATTEMPTS = 6;

/**
 * Répartit les cartes invisibles entre les trois autres mains.
 *
 * L'affectation se fait carte par carte, en commençant par les plus
 * contraintes : une carte qu'un seul siège peut détenir doit être placée avant
 * que ce siège ne soit rempli par des cartes indifférentes. Le tirage reste
 * aléatoire parmi les sièges possibles, pondéré par ce qu'il leur reste à
 * recevoir, faute de quoi les mains longues seraient systématiquement
 * sous-représentées.
 *
 * Renvoie `null` si aucune répartition n'a été trouvée : l'appelant se rabat
 * alors sur son jugement, plutôt que de raisonner sur une donne impossible.
 */
export function sampleHands(constraints: Constraints, rng: Rng): BySeat<Card[]> | null {
  const unknown = DECK.filter((card) => !constraints.seen.has(card));
  const others = ([0, 1, 2, 3] as Seat[]).filter((seat) => seat !== constraints.me);

  for (let round = 0; round < SAMPLING_ATTEMPTS; round += 1) {
    // Après plusieurs échecs, on relâche les coupes déduites : mieux vaut une
    // donne un peu fausse que pas de donne du tout.
    const strict = round < SAMPLING_ATTEMPTS - 1;
    const hands = tryDeal(unknown, others, constraints, strict, rng);
    if (hands) return hands;
  }
  return null;
}

function tryDeal(
  cards: readonly Card[],
  seats: readonly Seat[],
  limits: Constraints,
  strict: boolean,
  rng: Rng,
): BySeat<Card[]> | null {
  const need: BySeat<number> = [0, 0, 0, 0];
  for (const seat of seats) need[seat] = limits.counts[seat];
  const dealt: BySeat<Card[]> = [[], [], [], []];
  dealt[limits.me] = [...limits.hand];

  // Les cartes placées d'office d'abord : ce sont des certitudes, elles
  // tiennent même quand on relâche les coupes déduites.
  const pinned = new Set<Card>();
  for (const { seat, card } of limits.placed ?? []) {
    if (seat === limits.me || !cards.includes(card) || pinned.has(card)) continue;
    if (need[seat] <= 0) return null;
    dealt[seat].push(card);
    need[seat] -= 1;
    pinned.add(card);
  }

  const allowed = (seat: Seat, card: Card): boolean =>
    !strict || !limits.voids[seat].has(suitOf(card));

  // Les cartes les plus difficiles à placer partent en premier : une carte
  // qu'un seul siège peut détenir doit trouver sa place avant que ce siège ne
  // soit rempli par des cartes indifférentes.
  const ordered = cards.filter((card) => !pinned.has(card)).sort(
    (a, b) =>
      seats.filter((seat) => allowed(seat, a)).length -
      seats.filter((seat) => allowed(seat, b)).length,
  );

  for (const card of ordered) {
    const takers = seats.filter((seat) => need[seat] > 0 && allowed(seat, card));
    if (takers.length === 0) return null;
    // Tirage pondéré par ce qu'il reste à recevoir : à la régulière, les mains
    // longues seraient systématiquement sous-servies.
    const capacity = takers.reduce<number>((total, seat) => total + need[seat], 0);
    let draw = rng() * capacity;
    let chosen = takers[takers.length - 1]!;
    for (const seat of takers) {
      draw -= need[seat];
      if (draw <= 0) {
        chosen = seat;
        break;
      }
    }
    dealt[chosen].push(card);
    need[chosen] -= 1;
  }

  return seats.every((seat) => need[seat] === 0) ? dealt : null;
}

/**
 * Joue la donne imaginaire jusqu'au bout et renvoie les points de chaque camp.
 *
 * La politique de jeu est volontairement sommaire : prendre quand le pli en
 * vaut la peine, charger le partenaire maître, se défausser au moindre coût.
 * Elle voit toutes les mains, ce qui compense sa naïveté — et surtout elle est
 * la même pour les quatre joueurs, donc elle ne fausse aucun camp.
 */
export function run(playout: Playout, rng: Rng): ByTeam<number> {
  const points: ByTeam<number> = [0, 0];
  const hands: BySeat<Card[]> = [
    [...playout.hands[0]],
    [...playout.hands[1]],
    [...playout.hands[2]],
    [...playout.hands[3]],
  ];
  let trick = [...playout.trick];
  let turn = playout.turn;
  let trickNumber = playout.trickNumber;

  for (;;) {
    // Le pli complet se ramasse avant toute chose : la donne imaginaire peut
    // commencer sur une carte qui vient de le refermer.
    if (trick.length === 4) {
      const winner = trickWinner(trick, playout.trump);
      points[teamOf(winner)] +=
        trickPoints(trick, playout.trump) + (trickNumber === 8 ? LAST_TRICK_BONUS : 0);
      trick = [];
      turn = winner;
      trickNumber += 1;
      continue;
    }
    if (hands.every((hand) => hand.length === 0)) break;

    const card = pick(hands, turn, trick, playout.trump, trickNumber, rng);
    hands[turn] = hands[turn].filter((held) => held !== card);
    trick = [...trick, { seat: turn, card }];
    if (trick.length < 4) turn = nextSeat(turn);
  }

  return points;
}

/** Ce que coûte de lâcher une carte : ses points, et le pli qu'elle prendrait. */
function cost(card: Card, trump: Suit): number {
  const rank = strengthOf(card, trump);
  return pointsOf(card, trump) + (suitOf(card) === trump ? rank * 2.5 : rank * 0.8);
}

/** Choix rapide d'une carte, toutes mains visibles. */
function pick(
  hands: BySeat<Card[]>,
  seat: Seat,
  trick: readonly PlayedCard[],
  trump: Suit,
  trickNumber: number,
  rng: Rng,
): Card {
  const legal = legalMoves(hands[seat], trick, trump, seat);
  if (legal.length === 1) return legal[0]!;
  const der = trickNumber === 8 ? LAST_TRICK_BONUS : 0;

  if (trick.length === 0) {
    // Entame : encaisser ce que personne ne peut plus battre dans la couleur,
    // sinon sortir la carte la moins coûteuse.
    const cashable = legal.filter((card) => nobodyBeats(card, hands, seat, trump));
    if (cashable.length > 0) return pickBest(cashable, (card) => pointsOf(card, trump), rng);
    return pickBest(legal, (card) => -cost(card, trump), rng);
  }

  const master = trick[masterIndex(trick, trump)]!;
  const led = suitOf(trick[0]!.card);
  const pot = trickPoints(trick, trump) + der;

  if (master.seat === partnerOf(seat)) {
    // Le partenaire tient le pli : on le charge sans gaspiller d'atout.
    return pickBest(
      legal,
      (card) => pointsOf(card, trump) - (suitOf(card) === trump ? 30 : 0),
      rng,
    );
  }

  const winners = legal.filter((card) => beats(card, master.card, led, trump));
  if (winners.length > 0) {
    const cheapest = winners.reduce((low, card) =>
      cost(card, trump) < cost(low, trump) ? card : low,
    );
    const worth = pot + pointsOf(cheapest, trump);
    if (trick.length === 3 || worth >= cost(cheapest, trump)) return cheapest;
  }

  return pickBest(legal, (card) => -cost(card, trump), rng);
}

/** Aucune autre main ne détient de carte supérieure dans la couleur. */
function nobodyBeats(card: Card, hands: BySeat<Card[]>, seat: Seat, trump: Suit): boolean {
  const suit = suitOf(card);
  const strength = strengthOf(card, trump);
  return ([0, 1, 2, 3] as Seat[]).every(
    (other) =>
      other === seat ||
      hands[other].every(
        (held) => suitOf(held) !== suit || strengthOf(held, trump) < strength,
      ),
  );
}

function beats(card: Card, master: Card, led: Suit, trump: Suit): boolean {
  const cardIsTrump = suitOf(card) === trump;
  const masterIsTrump = suitOf(master) === trump;
  if (cardIsTrump !== masterIsTrump) return cardIsTrump;
  if (!cardIsTrump && suitOf(card) !== led) return false;
  return strengthOf(card, trump) > strengthOf(master, trump);
}

function pickBest(cards: readonly Card[], score: (card: Card) => number, rng: Rng): Card {
  let top = -Infinity;
  let ties: Card[] = [];
  for (const card of cards) {
    const value = score(card);
    if (value > top) {
      top = value;
      ties = [card];
    } else if (value === top) {
      ties.push(card);
    }
  }
  return ties[Math.floor(rng() * ties.length)] ?? cards[0]!;
}
