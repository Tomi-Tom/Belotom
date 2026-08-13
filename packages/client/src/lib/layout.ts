/** Placement des sièges à l'écran et dimensions des cartes. */

import { useEffect, useState } from 'react';

import type { Seat } from '@belotom/engine';

export type Position = 'bottom' | 'right' | 'top' | 'left';

/**
 * Tour de table, dans le sens des aiguilles d'une montre.
 *
 * Le joueur local est toujours en bas ; le siège suivant est donc son voisin
 * **de gauche** à l'écran, puis le partenaire en face, puis le voisin de
 * droite. Le moteur, lui, ignore l'écran : il enchaîne les sièges 0, 1, 2, 3,
 * et c'est ce tableau qui décide de la façon dont ça tourne visuellement.
 */
const CLOCKWISE: readonly Position[] = ['bottom', 'left', 'top', 'right'];

export function positionOf(seat: Seat, mySeat: Seat): Position {
  return CLOCKWISE[(seat - mySeat + 4) % 4]!;
}

export function seatAt(position: Position, mySeat: Seat): Seat {
  return ((mySeat + CLOCKWISE.indexOf(position)) % 4) as Seat;
}

export interface Metrics {
  /** Largeur d'une carte de la main locale. */
  hand: number;
  /** Largeur d'une carte posée au centre. */
  trick: number;
  /** Largeur d'un dos de carte adverse. */
  back: number;
  /** Largeur d'une carte dans l'encart « dernier pli ». */
  mini: number;
  compact: boolean;
}

/**
 * Dimensions des cartes selon la place disponible.
 *
 * La main locale prime : c'est elle qu'on lit à chaque tour, et ses index de
 * coin doivent rester déchiffrables sans se pencher. Sa largeur est bornée par
 * l'encombrement de l'éventail — huit cartes qui se chevauchent occupent
 * environ `hand * 5,1` de large (voir `fanTransform`), et cela doit tenir dans
 * l'écran le plus étroit de chaque palier : 390 px en mobile, 700 en tablette.
 */
const DESKTOP: Metrics = { hand: 132, trick: 112, back: 60, mini: 50, compact: false };
const TABLET: Metrics = { hand: 110, trick: 94, back: 50, mini: 44, compact: false };
const MOBILE: Metrics = { hand: 66, trick: 62, back: 40, mini: 34, compact: true };

export function useMetrics(): Metrics {
  const [metrics, setMetrics] = useState<Metrics>(() => pick(window.innerWidth, window.innerHeight));
  useEffect(() => {
    const onResize = () => setMetrics(pick(window.innerWidth, window.innerHeight));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return metrics;
}

function pick(width: number, height: number): Metrics {
  if (width < 700 || height < 560) return MOBILE;
  if (width < 1100) return TABLET;
  return DESKTOP;
}

/**
 * Éventail de la main locale : angle et décalage vertical de chaque carte.
 * L'écart est plafonné pour qu'une main de huit cartes tienne sur mobile sans
 * masquer les index, toujours situés en haut à gauche.
 */
export function fanTransform(index: number, count: number, width: number) {
  if (count <= 1) return { angle: 0, lift: 0, offset: 0 };
  const spread = Math.min(38, count * 5.4);
  const angle = -spread / 2 + (spread * index) / (count - 1);
  const lift = Math.abs(angle) * (width / 104) * 0.85;
  const overlap = Math.min(width * 0.42, (width * 0.62 * 8) / count);
  return { angle, lift, offset: overlap };
}
