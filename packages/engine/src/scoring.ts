/**
 * Décompte de fin de donne (`docs/RULES.md` §9).
 *
 * La règle du contrat n'est **pas** « le preneur doit faire 82 points » mais
 * « le preneur doit faire strictement plus que la défense », belote comprise :
 * dès qu'une belote entre en jeu, le seuil de 82 devient faux.
 */

import { BELOTE_BONUS, LAST_TRICK_BONUS, TOTAL_CARD_POINTS, TOTAL_DEAL_POINTS } from './cards.js';
import { teamOf, type Seat, type TeamId } from './rules.js';
import type { ByTeam, DealResultKind } from './types.js';

/** Bonus de dernier pli lorsqu'une équipe réalise les huit plis. */
export const CAPOT_LAST_TRICK_BONUS = 100;

/** Total d'une donne capot : 152 points de cartes + 100 de der. */
export const TOTAL_CAPOT_POINTS = TOTAL_CARD_POINTS + CAPOT_LAST_TRICK_BONUS;

export interface DealTally {
  /** Équipe du preneur. */
  takerTeam: TeamId;
  /** Points de cartes remportés par chaque équipe (hors der et hors belote). */
  cardPoints: ByTeam<number>;
  tricksWon: ByTeam<number>;
  lastTrickWinner: Seat;
  /** Équipe détenant roi + dame d'atout, s'il y en a une. */
  beloteTeam: TeamId | null;
  /** Cagnotte de litige en attente au début de la donne. */
  litigePot: number;
}

export interface DealSettlement {
  kind: DealResultKind;
  /** Totaux bruts, qui servent à départager le contrat. */
  raw: ByTeam<number>;
  /** Points effectivement marqués, cagnotte de litige incluse. */
  scored: ByTeam<number>;
  litigeAdded: number;
  litigeClaimed: number;
}

function other(team: TeamId): TeamId {
  return (1 - team) as TeamId;
}

export function settleDeal(tally: DealTally): DealSettlement {
  const { takerTeam, cardPoints, tricksWon, lastTrickWinner, beloteTeam, litigePot } = tally;
  const defenseTeam = other(takerTeam);

  if (cardPoints[0] + cardPoints[1] !== TOTAL_CARD_POINTS) {
    throw new Error(`Décompte incohérent : ${cardPoints[0]} + ${cardPoints[1]} ≠ ${TOTAL_CARD_POINTS}`);
  }

  const capotTeam: TeamId | null = tricksWon[0] === 8 ? 0 : tricksWon[1] === 8 ? 1 : null;
  const derBonus = capotTeam === null ? LAST_TRICK_BONUS : CAPOT_LAST_TRICK_BONUS;
  const derTeam = teamOf(lastTrickWinner);

  const bonus = (team: TeamId): number =>
    (team === derTeam ? derBonus : 0) + (team === beloteTeam ? BELOTE_BONUS : 0);
  const raw: ByTeam<number> = [cardPoints[0] + bonus(0), cardPoints[1] + bonus(1)];

  const belote = (team: TeamId): number => (team === beloteTeam ? BELOTE_BONUS : 0);

  const kind = resultKind(capotTeam, takerTeam, raw);
  const scored: ByTeam<number> = [0, 0];
  let litigeAdded = 0;

  switch (kind) {
    // Sur un capot, `raw` donne déjà la marque : le camp capot possède les 152
    // points de cartes et les 100 de der, le camp capoté ne garde que sa belote.
    case 'capot-takers':
    case 'capot-defense':
    case 'success':
      scored[0] = raw[0];
      scored[1] = raw[1];
      break;
    case 'fail':
      scored[defenseTeam] = TOTAL_DEAL_POINTS + belote(defenseTeam);
      scored[takerTeam] = belote(takerTeam);
      break;
    case 'tie':
      // La défense encaisse, le preneur ne garde que sa belote (imprenable) et
      // le reste de ses points part en cagnotte pour la donne suivante.
      scored[defenseTeam] = raw[defenseTeam];
      scored[takerTeam] = belote(takerTeam);
      litigeAdded = raw[takerTeam] - belote(takerTeam);
      break;
    case 'no-bid':
      break;
  }

  const dealWinner = winnerOfDeal(kind, takerTeam);
  const litigeClaimed = dealWinner === null ? 0 : litigePot;
  if (dealWinner !== null) scored[dealWinner] += litigePot;

  return { kind, raw, scored, litigeAdded, litigeClaimed };
}

function resultKind(capotTeam: TeamId | null, takerTeam: TeamId, raw: ByTeam<number>): DealResultKind {
  if (capotTeam !== null) return capotTeam === takerTeam ? 'capot-takers' : 'capot-defense';
  const takers = raw[takerTeam];
  const defense = raw[other(takerTeam)];
  if (takers > defense) return 'success';
  if (takers < defense) return 'fail';
  return 'tie';
}

/** Équipe qui remporte la donne, et donc la cagnotte de litige en attente. */
export function winnerOfDeal(kind: DealResultKind, takerTeam: TeamId): TeamId | null {
  switch (kind) {
    case 'success':
    case 'capot-takers':
      return takerTeam;
    case 'fail':
    case 'capot-defense':
      return other(takerTeam);
    case 'tie':
    case 'no-bid':
      return null;
  }
}
