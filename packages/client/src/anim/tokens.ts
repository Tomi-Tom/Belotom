/**
 * Réglages d'animation, en un seul endroit.
 *
 * Les durées d'affichage (`HOLD`) et les ressorts des composants doivent rester
 * cohérents : si le ramassage d'un pli dure plus longtemps que le temps où ce
 * pli reste à l'écran, l'animation est coupée en plein vol. Les garder côte à
 * côte rend cette contrainte visible.
 */

import type { Transition } from 'motion/react';

export const SPRING = {
  /** Entrée d'une carte en main, et retour à sa place dans l'éventail. */
  card: { type: 'spring', stiffness: 340, damping: 30 },
  /** Vol d'une carte vers le centre de la table. */
  flight: { type: 'spring', stiffness: 280, damping: 26 },
  /** Ramassage du pli vers l'encart du dernier pli. */
  collect: { type: 'spring', stiffness: 260, damping: 30 },
  /** Apparition d'un badge (preneur, belote). */
  badge: { type: 'spring', stiffness: 420, damping: 20 },
  /** Battement d'un score qui change. */
  score: { type: 'spring', stiffness: 500, damping: 24 },
} satisfies Record<string, Transition>;

/** Décalage entre deux cartes d'une même salve de distribution, en secondes. */
export const DEAL_STAGGER = 0.055;

/**
 * Temps pendant lequel chaque étape reste lisible avant que la suivante ne
 * soit appliquée. Ces valeurs bornent les animations ci-dessus.
 */
export const HOLD = {
  dealStart: 1200,
  contract: 850,
  trick: 1500,
  belote: 700,
} as const;

/** Durée du tressautement d'une carte refusée, en millisecondes. */
export const REFUSAL_SHAKE_MS = 420;

/** Durées de vie des messages éphémères, en millisecondes. */
export const ANNOUNCEMENT_MS = 2200;
export const NOTICE_MS = 3600;
