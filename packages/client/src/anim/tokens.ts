/**
 * Réglages d'animation, en un seul endroit.
 *
 * Deux familles de valeurs cohabitent ici, et il faut qu'elles restent
 * d'accord : les ressorts, qui disent comment une chose bouge, et les temps de
 * lecture (`HOLD`), qui disent combien de temps l'état reste à l'écran avant
 * que le suivant ne s'applique. Un ramassage de pli plus long que le temps où
 * ce pli est affiché serait coupé en plein vol.
 *
 * Les pauses ne sont pas de la décoration : une couleur d'atout annoncée, une
 * belote, un pli qui bascule sont des informations qu'il faut le temps de
 * lire. On les tient volontairement à l'écran.
 */

import type { Transition } from 'motion/react';

export const SPRING = {
  /**
   * Entrée d'une carte en main, et retour à sa place dans l'éventail.
   * Volontairement raide : une carte qu'on distribue claque sur le tapis, elle
   * ne s'y pose pas en flottant.
   */
  card: { type: 'spring', stiffness: 620, damping: 30 },
  /** Vol d'une carte vers le centre de la table. */
  flight: { type: 'spring', stiffness: 280, damping: 26 },
  /** Ramassage du pli vers l'encart du dernier pli. */
  collect: { type: 'spring', stiffness: 260, damping: 30 },
  /** Apparition d'un badge (preneur, belote). */
  badge: { type: 'spring', stiffness: 420, damping: 20 },
  /** Battement d'un score qui change. */
  score: { type: 'spring', stiffness: 500, damping: 24 },
  /** Entrée d'un panneau qui prend toute l'attention. */
  spotlight: { type: 'spring', stiffness: 260, damping: 24 },
} satisfies Record<string, Transition>;

/**
 * Distribution : la table se sert paquet par paquet, comme à la main.
 *
 * Les écarts sont serrés à dessein. Une distribution qui prend son temps est
 * jolie la première fois et pesante les vingt suivantes : ce qu'on veut lire,
 * c'est le sens du service — qui donne, qui est servi d'abord — pas chaque
 * carte une par une. Le geste doit rester perceptible, pas contemplatif.
 */
export const DEAL = {
  /** Écart entre deux cartes d'un même paquet, en secondes. */
  card: 0.025,
  /** Écart entre deux joueurs servis. */
  seat: 0.075,
  /** Respiration entre la première salve (trois cartes) et la seconde (deux). */
  packet: 0.06,
  /** Distance parcourue par une carte depuis le paquet, en fraction de sa largeur. */
  travel: 2.6,
} as const;

/**
 * Délai avant qu'une carte donnée n'atterrisse.
 *
 * `seatOrder` est le rang du siège dans l'ordre de service (0 pour le premier
 * servi, à la droite du donneur). `index` est la place de la carte dans la
 * main : les cinq premières viennent de la donne initiale, en deux paquets de
 * trois puis deux ; les suivantes sont le complément distribué après la prise.
 */
export function dealDelay(seatOrder: number, index: number): number {
  if (index >= 5) return DEAL.packet + (index - 5) * DEAL.card + seatOrder * DEAL.seat * 0.5;
  const packet = index < 3 ? 0 : 1;
  const within = index < 3 ? index : index - 3;
  const packetBase = packet * (4 * DEAL.seat + DEAL.packet);
  return packetBase + seatOrder * DEAL.seat + within * DEAL.card;
}

/**
 * Durée totale d'une distribution complète, marge comprise, en millisecondes.
 * La marge couvre le temps que le ressort de la dernière carte se pose.
 */
export const DEAL_DURATION_MS = (dealDelay(3, 4) + 0.35) * 1000;

/**
 * Temps pendant lequel chaque étape reste lisible avant que la suivante ne
 * s'applique. Ces valeurs bornent les animations ci-dessus.
 */
export const HOLD = {
  /** Le temps que les vingt cartes soient servies et la retourne dévoilée. */
  dealStart: DEAL_DURATION_MS + 600,
  /** Qui a pris, et à quelle couleur : l'information de la manche. */
  contract: 1600,
  /** Le complément de distribution après la prise. */
  handsCompleted: 600,
  /** Regarder qui remporte le pli avant qu'il ne soit ramassé. */
  trick: 1700,
  /** Belote et rebelote méritent leur seconde. */
  belote: 1100,
} as const;

/** Durée du tressautement d'une carte refusée, en millisecondes. */
export const REFUSAL_SHAKE_MS = 420;

/** Durées de vie des messages éphémères, en millisecondes. */
export const ANNOUNCEMENT_MS = 2200;
export const NOTICE_MS = 3600;
/** Un panneau qui occupe le centre de l'écran s'efface un peu avant sa pause. */
export const SPOTLIGHT_MS = 1400;
