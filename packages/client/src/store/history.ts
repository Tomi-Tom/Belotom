/**
 * L'historique des donnes, et la phrase qui nomme le moment décisif.
 *
 * Un écran de fin qui dit « 501 – 380 en six donnes » raconte le résultat.
 * Ce qu'on se raconte en rangeant les cartes, c'est la donne où tout a
 * basculé : c'est cette ligne-là qu'on ajoute.
 */

import { SUIT_LABELS, type DealResultKind, type Suit } from '@belotom/engine';

export interface DealRecord {
  dealNumber: number;
  /** Le nom du preneur, ou `null` si personne n'a pris. */
  taker: string | null;
  trump: Suit | null;
  result: DealResultKind;
  scored: [number, number];
}

/** L'écart à partir duquel une donne « fait basculer » la partie. */
const BASCULE = 150;

/**
 * La donne qui fait le fait saillant : un capot d'abord, sinon la donne au plus
 * grand écart s'il dépasse le seuil de bascule. `null` pour une partie égale.
 */
export function factRecord(
  records: readonly DealRecord[],
): { record: DealRecord; kind: 'capot' | 'bascule' } | null {
  const capot = records.find(
    (record) => record.result === 'capot-takers' || record.result === 'capot-defense',
  );
  if (capot && capot.trump) return { record: capot, kind: 'capot' };

  const bascule = records.reduce<DealRecord | null>((meilleur, record) => {
    const ecart = Math.abs(record.scored[0] - record.scored[1]);
    return !meilleur || ecart > Math.abs(meilleur.scored[0] - meilleur.scored[1])
      ? record
      : meilleur;
  }, null);
  if (bascule && Math.abs(bascule.scored[0] - bascule.scored[1]) >= BASCULE) {
    return { record: bascule, kind: 'bascule' };
  }
  return null;
}

/** Nomme le moment décisif d'une partie, pour la dernière ligne de l'écran de fin. */
export function factSentence(records: readonly DealRecord[]): string {
  const fait = factRecord(records);
  if (fait?.kind === 'capot' && fait.record.trump) {
    return `la donne ${fait.record.dealNumber}, capot à ${SUIT_LABELS[fait.record.trump].toLowerCase()}`;
  }
  if (fait) return `la donne ${fait.record.dealNumber}, où tout a basculé`;
  return 'une partie sans éclat, et c’est bien aussi';
}
