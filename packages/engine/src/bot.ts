/**
 * Joueur automatique.
 *
 * Le robot ne décide qu'à partir d'une `GameView` : exactement ce qu'un humain
 * assis à sa place verrait. Il ne peut donc pas tricher, et la même fonction
 * sert au serveur comme aux scripts de test.
 *
 * Il décide en deux temps. D'abord il lit la table : quelles cartes sont
 * tombées, qui s'est montré dépourvu de quelle couleur. Puis, pour chaque carte
 * jouable, il se raconte des centaines de donnes compatibles avec ce qu'il a vu
 * et les joue jusqu'au bout (`playout.ts`) : il garde celle qui rapporte le plus
 * en moyenne. C'est la méthode habituelle des jeux de plis — elle ne raisonne
 * pas, elle essaie, et elle joue nettement mieux qu'un jeu de règles.
 *
 * Le jugement à l'ancienne subsiste dessous, en filet : si aucune donne
 * plausible ne peut être tirée, le robot retombe sur des principes simples
 * plutôt que sur un raisonnement bâti sur une donne impossible.
 */

import {
  pointsOf,
  rankOf,
  strengthOf,
  suitOf,
  LAST_TRICK_BONUS,
  RANKS,
  SUITS,
  type Card,
  type Rank,
  type Suit,
} from './cards.js';
import { masterIndex, nextSeat, partnerOf, teamOf, type PlayedCard, type Seat } from './rules.js';
import { run as runPlayout, sampleHands, type Constraints } from './playout.js';
import type { BySeat, Rng } from './types.js';
import type { GameView } from './views.js';

// ── Enchères ────────────────────────────────────────────────────────────────

/**
 * Valeur d'un atout, en « points de donne » espérés.
 *
 * Ce n'est pas son barème : le valet et le neuf valent bien plus que leurs 20
 * et 14 points, parce qu'ils prennent aussi les plis des autres. À l'inverse le
 * dix d'atout, qui se fait capturer, vaut moins que son étiquette.
 */
const TRUMP_VALUE: Record<Rank, number> = {
  J: 26,
  '9': 18,
  A: 12,
  '10': 9,
  K: 6,
  Q: 5,
  '8': 3,
  '7': 2,
};

/** Prime de longueur à l'atout : couper, c'est prendre les points des autres. */
const LENGTH_BONUS = [0, 0, 2, 8, 16, 26, 34, 40, 44] as const;

/**
 * Seuil de prise, exprimé dans l'échelle de `handStrength`.
 *
 * Il est bien en dessous des 82 points du contrat, et ce n'est pas de la
 * témérité : le partenaire, dont on ne sait rien, apporte sa part. La valeur
 * est calibrée par simulation (`arena.ts`, plusieurs milliers de donnes) :
 * c'est celle qui marque le plus de points, et elle a le bon goût de ne laisser
 * une table de robots annuler qu'une donne sur trente — un seuil prudent en
 * annule une sur six, et une donne annulée n'amuse personne.
 */
const TAKE_THRESHOLD = 40;

/**
 * Amplitude du flottement appliqué au seuil.
 *
 * Un seuil fixe se remonte : voir un robot prendre au premier tour révélerait
 * exactement ce qu'il tient. Le flottement ne rend pas le robot meilleur, il
 * l'empêche d'être un livre ouvert.
 */
const THRESHOLD_JITTER = 8;

/** Ce qu'une main promet si `trump` devient l'atout, tous apports compris. */
export function handStrength(hand: readonly Card[], trump: Suit): number {
  const trumps = hand.filter((card) => suitOf(card) === trump);
  let score = LENGTH_BONUS[Math.min(trumps.length, 8)]!;
  for (const card of trumps) score += TRUMP_VALUE[rankOf(card)];

  // Belote-rebelote : vingt points qui ne dépendent de personne.
  if (trumps.some((card) => rankOf(card) === 'K') && trumps.some((card) => rankOf(card) === 'Q')) {
    score += 20;
  }

  for (const suit of SUITS) {
    if (suit === trump) continue;
    const cards = hand.filter((card) => suitOf(card) === suit);
    const ranks = new Set(cards.map((card) => rankOf(card)));

    // Un as passe presque toujours au premier tour de sa couleur ; encore
    // faut-il avoir l'atout pour le sortir avant qu'on ne le coupe.
    if (ranks.has('A')) score += trumps.length >= 2 ? 11 : 8;
    // Un dix ne vaut que s'il est gardé : seul, il nourrit l'adversaire.
    if (ranks.has('10')) score += ranks.has('A') ? 8 : cards.length >= 3 ? 5 : 1;
    if (ranks.has('K')) score += ranks.has('A') || cards.length >= 3 ? 3 : 1;

    // Couper vaut mieux que fournir : une couleur absente, ou réduite à une
    // carte, promet des plis quand on a l'atout pour en profiter.
    if (cards.length === 0 && trumps.length >= 3) score += 9;
    else if (cards.length === 1 && !ranks.has('A') && trumps.length >= 4) score += 4;
  }

  return score;
}

/**
 * Assez d'atouts pour porter un contrat ?
 *
 * Un seul atout qui n'est pas le valet ne tient pas la couleur : le premier
 * atout adverse le capture, et les as d'à côté se font couper. Aucun joueur de
 * café ne prend là-dessus, quelle que soit la force du reste de la main — le
 * seuil numérique de `handStrength` ne suffisait pas à l'exclure.
 */
function holdsTrump(hand: readonly Card[], trump: Suit): boolean {
  const trumps = hand.filter((card) => suitOf(card) === trump);
  return trumps.length >= 2 || trumps.some((card) => rankOf(card) === 'J');
}

/**
 * Sièges dans l'ordre de parole, en partant du voisin du donneur.
 * Recalculé ici plutôt qu'importé du moteur : le robot n'a droit qu'à la vue.
 */
function speakingOrder(dealer: Seat): Seat[] {
  return [0, 1, 2, 3].map((offset) => ((dealer + 1 + offset) % 4) as Seat);
}

/** Le partenaire a-t-il déjà passé dans le tour d'enchères en cours ? */
function partnerHasPassed(view: GameView): boolean {
  const spoken = speakingOrder(view.deal.dealer).slice(0, view.deal.passes);
  return spoken.includes(partnerOf(view.seat));
}

export function chooseBid(
  view: GameView,
  rng: Rng = Math.random,
): { action: 'take' | 'pass'; suit?: Suit } {
  const turned = view.deal.turnedCard;
  if (!turned) return { action: 'pass' };
  const turnedSuit = suitOf(turned);

  let threshold = TAKE_THRESHOLD + (rng() - 0.5) * THRESHOLD_JITTER;
  // Un partenaire qui a passé a annoncé sa faiblesse : il faudra porter le
  // contrat presque seul.
  if (partnerHasPassed(view)) threshold += 9;
  // Dernier à parler au second tour : passer condamne la donne. Le rabais reste
  // mesuré, car chuter coûte 162 points quand une donne annulée n'en coûte aucun.
  if (view.deal.round === 2 && view.deal.passes === 3) threshold -= 5;

  if (view.deal.round === 1) {
    // La retourne compte : elle rejoindra la main du preneur, comme atout.
    const future = [...view.hand, turned];
    return holdsTrump(future, turnedSuit) && handStrength(future, turnedSuit) >= threshold
      ? { action: 'take' }
      : { action: 'pass' };
  }

  // Au second tour aussi la retourne rejoint la main du preneur, mais comme
  // carte ordinaire : elle ne pèse plus que par ce qu'elle vaut hors atout.
  let best: { suit: Suit; strength: number } | null = null;
  for (const suit of SUITS) {
    if (suit === turnedSuit) continue;
    if (!holdsTrump(view.hand, suit)) continue;
    const strength = handStrength([...view.hand, turned], suit);
    if (!best || strength > best.strength) best = { suit, strength };
  }
  return best && best.strength >= threshold
    ? { action: 'take', suit: best.suit }
    : { action: 'pass' };
}

// ── Lecture de la table ─────────────────────────────────────────────────────

/** Ce que le robot a retenu de la donne en cours. */
interface Table {
  trump: Suit;
  me: Seat;
  partner: Seat;
  /** Cartes hors circulation de son point de vue : tombées, ou dans sa main. */
  seen: Set<Card>;
  /** Couleurs dont un siège s'est montré dépourvu. */
  voids: BySeat<Set<Suit>>;
  /** Cartes encore en main dont on sait qui les tient. */
  placed: { seat: Seat; card: Card }[];
}

/**
 * Reconstitue la mémoire de la donne.
 *
 * Deux déductions y sont faites, celles que fait aussi un joueur attentif : ne
 * pas fournir la couleur demandée, c'est ne plus en avoir ; se défausser alors
 * qu'un adversaire tient le pli, c'est ne plus avoir d'atout — la règle
 * obligeait à couper, ou au moins à sous-couper.
 */
function readTable(view: GameView): Table {
  const trump = view.deal.trump!;
  const seen = new Set<Card>(view.hand);
  const voids: BySeat<Set<Suit>> = [new Set(), new Set(), new Set(), new Set()];

  const record = (cards: readonly PlayedCard[]): void => {
    for (const played of cards) seen.add(played.card);
    if (cards.length === 0) return;
    const led = suitOf(cards[0]!.card);
    for (let index = 1; index < cards.length; index += 1) {
      const { seat, card } = cards[index]!;
      if (suitOf(card) === led) continue;
      voids[seat].add(led);
      if (suitOf(card) === trump) continue;
      const master = cards[masterIndex(cards.slice(0, index), trump)]!;
      if (master.seat !== partnerOf(seat)) voids[seat].add(trump);
    }
  };

  for (const trick of view.deal.tricks) record(trick.cards);
  record(view.deal.trick);

  // La retourne est partie chez le preneur, sous les yeux de tous : tant
  // qu'elle n'est pas tombée, c'est lui qui l'a.
  const placed: { seat: Seat; card: Card }[] = [];
  const turnUp = view.deal.turnUp;
  if (turnUp && turnUp.holder !== null && turnUp.holder !== view.seat && !seen.has(turnUp.card)) {
    placed.push({ seat: turnUp.holder, card: turnUp.card });
  }
  // « Belote ! » : celui qui l'annonce tient l'autre figure, roi ou dame
  // d'atout. Elle tombera à son tour avec « Rebelote ».
  const belote = view.deal.beloteSeat;
  if (view.deal.beloteProgress === 1 && belote !== null && belote !== view.seat) {
    for (const rank of ['K', 'Q'] as const) {
      const sister = `${rank}${trump}` as Card;
      if (!seen.has(sister)) placed.push({ seat: belote, card: sister });
    }
  }

  return { trump, me: view.seat, partner: partnerOf(view.seat), seen, voids, placed };
}

/**
 * Ce que le robot sait des mains cachées, prêt pour le tirage des donnes
 * imaginaires. Exporté pour les tests.
 */
export function observedConstraints(view: GameView): Constraints {
  const table = readTable(view);
  return constraintsOf(view, table);
}

function constraintsOf(view: GameView, table: Table): Constraints {
  return {
    trump: table.trump,
    seen: table.seen,
    counts: view.deal.handCounts,
    voids: table.voids,
    me: view.seat,
    hand: view.hand,
    placed: table.placed,
  };
}

/** Cartes d'une couleur encore réparties entre les trois autres mains. */
function outstanding(table: Table, suit: Suit): Card[] {
  return RANKS.map((rank) => `${rank}${suit}` as Card).filter((card) => !table.seen.has(card));
}

/** Aucune carte encore en circulation ne bat celle-ci dans sa couleur. */
function isMaster(table: Table, card: Card): boolean {
  const strength = strengthOf(card, table.trump);
  return outstanding(table, suitOf(card)).every(
    (other) => strengthOf(other, table.trump) < strength,
  );
}

/** Sièges adverses. */
function opponentsOf(table: Table): Seat[] {
  return ([0, 1, 2, 3] as Seat[]).filter((seat) => seat % 2 !== table.me % 2);
}

/** Un adversaire peut-il encore couper cette couleur ? */
function canBeRuffed(table: Table, suit: Suit): boolean {
  if (suit === table.trump) return false;
  if (outstanding(table, table.trump).length === 0) return false;
  // On ne compte que les coupes avérées : un adversaire qui n'a pas encore
  // montré son jeu peut tout aussi bien fournir.
  return opponentsOf(table).some(
    (seat) => table.voids[seat].has(suit) && !table.voids[seat].has(table.trump),
  );
}

/** `card` bat-elle la carte maîtresse du pli ? */
function beats(card: Card, master: Card, led: Suit, trump: Suit): boolean {
  const cardIsTrump = suitOf(card) === trump;
  const masterIsTrump = suitOf(master) === trump;
  if (cardIsTrump !== masterIsTrump) return cardIsTrump;
  if (!cardIsTrump && suitOf(card) !== led) return false;
  return strengthOf(card, trump) > strengthOf(master, trump);
}

/**
 * Ce que coûte de se séparer d'une carte, indépendamment du pli en cours.
 *
 * Un atout se garde : il prendra un pli plus tard. Une carte maîtresse aussi,
 * mais elle ne vaut que ce qu'elle rapportera. Le reste ne coûte presque rien.
 */
function tempo(table: Table, card: Card): number {
  if (suitOf(card) === table.trump) return 2 + strengthOf(card, table.trump) * 1.7;
  if (isMaster(table, card)) return 3 + pointsOf(card, table.trump) * 0.5;
  return strengthOf(card, table.trump) * 0.35;
}

// ── Jeu de la carte ─────────────────────────────────────────────────────────

/** Prime accordée au fait de garder la main : on choisit l'entame suivante. */
const LEAD_BONUS = 3;

/**
 * Nombre de donnes imaginaires jouées à chaque coup, toutes cartes confondues.
 *
 * Le budget est réparti entre les cartes jouables : huit cartes au premier pli
 * se partagent le même effort que deux au dernier. Au-delà, le gain mesuré en
 * arène cesse d'être discernable du bruit ; en deçà, le tirage tranche mal. À
 * ce niveau, un coup coûte quelques millisecondes — invisible derrière le temps
 * de réflexion simulé.
 */
const PLAYOUT_BUDGET = 480;
/** En dessous, le tirage ne dit plus rien : autant s'en remettre au jugement. */
const MIN_SAMPLES = 6;

export function chooseCard(view: GameView, rng: Rng = Math.random): Card {
  const { deal, playable } = view;
  if (playable.length === 0) throw new Error('Aucune carte jouable');
  if (playable.length === 1 || deal.trump === null) return playable[0]!;

  const table = readTable(view);
  return search(view, table, rng) ?? judgement(view, table, rng);
}

/**
 * Choix par simulation.
 *
 * Pour chaque donne imaginaire compatible avec ce qu'on a vu, on essaie chacune
 * des cartes jouables et on va au bout : la carte retenue est celle qui, en
 * moyenne, laisse le plus de points à son camp. Renvoie `null` si aucune donne
 * plausible n'a pu être tirée — le jugement reprend alors la main.
 */
function search(view: GameView, table: Table, rng: Rng): Card | null {
  const { playable } = view;
  const samples = Math.max(MIN_SAMPLES, Math.round(PLAYOUT_BUDGET / playable.length));
  const constraints = constraintsOf(view, table);

  const totals = new Map<Card, number>(playable.map((card) => [card, 0]));
  let dealt = 0;

  for (let sample = 0; sample < samples; sample += 1) {
    const hands = sampleHands(constraints, rng);
    if (!hands) continue;
    dealt += 1;
    for (const card of playable) {
      const mine = hands[view.seat].filter((held) => held !== card);
      const imagined: BySeat<Card[]> = [hands[0], hands[1], hands[2], hands[3]];
      imagined[view.seat] = mine;
      const points = runPlayout(
        {
          trump: table.trump,
          hands: imagined,
          trick: [...view.deal.trick, { seat: view.seat, card }],
          turn: nextSeat(view.seat),
          trickNumber: view.deal.trickNumber,
        },
        rng,
      );
      totals.set(card, totals.get(card)! + points[teamOf(view.seat)]);
    }
  }

  if (dealt === 0) return null;
  return best(playable, (card) => totals.get(card)! / dealt - awkwardness(view, table, card), rng);
}

/**
 * Prix des coups qu'aucun joueur de café ne fait, en points de donne.
 *
 * La simulation joue ses donnes imaginaires avec une politique sommaire : elle
 * trouve parfois rentable un coup qu'un humain juge maladroit, pour un gain
 * qui tient du bruit de tirage. On le lui fait payer, juste assez pour que le
 * coup naturel l'emporte quand les deux se valent à peu près.
 *
 * - entamer un dix sec quand l'as de la couleur est dehors : il se fait
 *   capturer, dix points offerts ;
 * - dernier à jouer sur un pli perdu, y jeter dix points de plus que
 *   nécessaire.
 *
 * Valeurs mesurées en arène (12 nov. 2026, 1 500 donnes en miroir, duels
 * croisés de 2 000 donnes contre la version sans prix) : les points offerts
 * en dernier passent de 66 à 7, les dix d'atout lâchés de 4 à 0, les entames
 * d'un dix sec de 50 à 37, sans perte de force mesurable (−0,9 et +0,6 point
 * par donne selon la graine, dans le bruit). Des prix deux fois plus forts
 * coûtaient 5 points par donne. Noter la simulation sur le résultat réel de
 * la donne (`settleDeal`) a aussi été essayé : aucun gain, ni en force ni en
 * maladresses.
 */
const AWKWARD_BARE_TEN = 6;
const AWKWARD_GIFT = 4;

/** Maladresse d'un coup, vue de la table du robot. Exporté pour les tests. */
export function awkwardnessOf(view: GameView, card: Card): number {
  return awkwardness(view, readTable(view), card);
}

function awkwardness(view: GameView, table: Table, card: Card): number {
  const { trick } = view.deal;
  const trump = table.trump;
  const suit = suitOf(card);

  if (trick.length === 0) {
    if (rankOf(card) !== '10' || suit === trump) return 0;
    const bare = view.hand.filter((held) => suitOf(held) === suit).length === 1;
    const aceOut = !table.seen.has(`A${suit}` as Card);
    return bare && aceOut ? AWKWARD_BARE_TEN : 0;
  }

  if (trick.length === 3) {
    const led = suitOf(trick[0]!.card);
    const master = trick[masterIndex(trick, trump)]!;
    if (master.seat === table.partner || beats(card, master.card, led, trump)) return 0;
    const points = pointsOf(card, trump);
    const cheaper = view.playable.some(
      (other) => !beats(other, master.card, led, trump) && pointsOf(other, trump) <= points - 10,
    );
    return cheaper ? AWKWARD_GIFT : 0;
  }
  return 0;
}

/** Choix au jugement, quand la simulation n'a rien à dire. */
function judgement(view: GameView, table: Table, rng: Rng): Card {
  return view.deal.trick.length === 0 ? lead(view, table, rng) : follow(view, table, rng);
}

/**
 * Entame.
 *
 * Trois réflexes, dans cet ordre : tirer les atouts quand on tient le plus
 * fort, encaisser ce que personne ne peut plus battre ni couper, et sinon
 * sortir la carte la moins coûteuse sans ouvrir une couleur qu'on ne tient pas.
 */
function lead(view: GameView, table: Table, rng: Rng): Card {
  const { playable } = view;
  const trump = table.trump;
  const myTrumps = playable.filter((card) => suitOf(card) === trump);

  // Chasser l'atout : chaque atout qu'ils posent est un atout qui ne coupera
  // plus nos as. On ne le fait qu'avec le maître en main, sinon on offre le pli.
  if (outstanding(table, trump).length > 0 && myTrumps.length >= 2) {
    const top = strongest(myTrumps, table);
    if (isMaster(table, top)) return top;
  }

  // Encaisser : une couleur maîtresse que personne ne peut plus couper.
  const cashable = playable.filter(
    (card) => suitOf(card) !== trump && isMaster(table, card) && !canBeRuffed(table, suitOf(card)),
  );
  if (cashable.length > 0) return best(cashable, (card) => pointsOf(card, trump), rng);

  // Sortie de sécurité : le moins de points possible, en préservant l'atout et
  // les couleurs où l'on garde une figure sans son maître.
  return best(
    playable,
    (card) => {
      let score = -pointsOf(card, trump) * 2.5 - strengthOf(card, trump) * 0.6;
      if (suitOf(card) === trump) score -= 14;
      score -= exposure(view, table, suitOf(card)) * 4;
      return score;
    },
    rng,
  );
}

/**
 * Risque à ouvrir une couleur : les figures qu'on y garde sans en tenir le
 * maître se feront capturer dès que l'adversaire s'en emparera.
 */
function exposure(view: GameView, table: Table, suit: Suit): number {
  if (suit === table.trump) return 0;
  let risk = 0;
  for (const card of view.hand) {
    if (suitOf(card) !== suit) continue;
    const rank = rankOf(card);
    if ((rank === 'K' || rank === 'Q' || rank === '10') && !isMaster(table, card)) risk += 1;
  }
  return risk;
}

/**
 * Jeu en cours de pli.
 *
 * Chaque carte jouable est évaluée par l'espérance de points qu'elle laisse à
 * la table : ce que le pli rapporte s'il nous revient, ce qu'il coûte s'il part
 * en face, moins ce que la carte aurait valu plus tard.
 */
function follow(view: GameView, table: Table, rng: Rng): Card {
  const { deal, playable } = view;
  const trump = table.trump;
  const trick = deal.trick;
  const led = suitOf(trick[0]!.card);
  const master = trick[masterIndex(trick, trump)]!;
  const pot = trick.reduce((total, played) => total + pointsOf(played.card, trump), 0);
  const isLast = trick.length === 3;
  // Le quatrième à jouer est le partenaire du deuxième : il ne reste donc un
  // allié à parler après nous que lorsqu'on répond en deuxième position.
  const partnerToCome = trick.length === 1;
  const derBonus = deal.trickNumber === 8 ? LAST_TRICK_BONUS : 0;

  return best(
    playable,
    (card) => {
      const stake = pot + pointsOf(card, trump) + derBonus;
      let value: number;

      if (beats(card, master.card, led, trump)) {
        // On prend le pli — reste à savoir s'il tiendra jusqu'au bout.
        const certain = isLast || unbeatable(table, card, led);
        value = certain ? stake + LEAD_BONUS : 0.3 * stake;
      } else if (master.seat === table.partner) {
        // Le partenaire tient : on charge s'il est à l'abri, on retient sinon.
        const safe = isLast || unbeatable(table, master.card, led);
        value = safe ? stake : 0.2 * stake;
      } else {
        // Le pli part en face : chaque point posé dessus est un point perdu.
        value = partnerToCome ? -0.1 * stake : -0.9 * stake;
      }

      return value - tempo(table, card);
    },
    rng,
  );
}

/**
 * Personne parmi ceux qui restent à jouer ne peut battre cette carte.
 *
 * On ne raisonne que sur du certain : les cartes encore en circulation, et les
 * couleurs dont un adversaire s'est montré dépourvu. Dans le doute, on répond
 * non — surestimer sa position coûte des plis.
 */
function unbeatable(table: Table, card: Card, led: Suit): boolean {
  // `outstanding` exclut déjà les cartes posées sur le pli en cours : ne restent
  // que celles qui dorment encore dans une main.
  if (!isMaster(table, card)) return false;
  if (suitOf(card) === table.trump) return true;
  // Reste la coupe : elle ne menace que si un adversaire est dépourvu de la
  // couleur demandée tout en gardant de l'atout.
  return !canBeRuffed(table, led);
}

/** Carte la plus forte d'un lot, dans sa propre couleur. */
function strongest(cards: readonly Card[], table: Table): Card {
  return cards.reduce((top, card) =>
    strengthOf(card, table.trump) > strengthOf(top, table.trump) ? card : top,
  );
}

/**
 * Meilleure carte selon `score`, au hasard entre ex æquo.
 *
 * Départager toujours dans le même sens rendrait la main du robot lisible :
 * entre deux cartes de valeur égale, le choix ne doit rien apprendre.
 */
function best(cards: readonly Card[], score: (card: Card) => number, rng: Rng): Card {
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
