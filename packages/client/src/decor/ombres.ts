/**
 * Les ombres des cartes suivent la lampe.
 *
 * Chaque carte posée porte deux ombres (voir `.card__ombre` dans
 * `bistrot.css`) : une ombre de contact, nette, et une ombre d'ambiance,
 * diffuse, décalée à l'opposé de la lampe. Le décalage est écrit en variables
 * CSS (`--sx`, `--sy`), et seulement quand il change : on n'anime jamais une
 * ombre, on déplace son calque.
 */

import type { Point } from './scene.js';

const K = 0.02;
const SELECTEUR = '[aria-label="Votre main"] .card, [aria-label="Pli en cours"] .card';

export function decalage(carte: Point, lampe: Point): { sx: number; sy: number } {
  return {
    sx: Math.round(Math.max(-12, Math.min(12, (carte.x - lampe.x) * K))),
    sy: Math.round(Math.max(-6, Math.min(14, (carte.y - lampe.y) * K))),
  };
}

export function majOmbres(lampe: Point): void {
  if (typeof document === 'undefined') return;
  /* Pendant qu'une carte vole ou qu'un pli se ramasse, la table bouge à
     chaque image : relever douze rectangles forcerait une mise en page au
     milieu de l'animation, pour des ombres qu'on ne regarde pas à cet
     instant. On se recale au repos suivant. */
  if (document.querySelector('.card-flight, [data-collecting="true"]')) return;
  for (const el of document.querySelectorAll<HTMLElement>(SELECTEUR)) {
    const b = el.getBoundingClientRect();
    if (b.width === 0) continue;
    const { sx, sy } = decalage({ x: b.left + b.width / 2, y: b.top + b.height / 2 }, lampe);
    const v = `${sx}:${sy}`;
    if (el.dataset.ombre === v) continue;
    el.dataset.ombre = v;
    el.style.setProperty('--sx', String(sx));
    el.style.setProperty('--sy', String(sy));
  }
}
