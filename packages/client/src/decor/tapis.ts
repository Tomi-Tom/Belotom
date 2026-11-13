/**
 * Où est posé le tapis : une seule règle pour l'accueil, le salon et la table.
 *
 * Le tapis est un objet de la scène, pas de l'écran : il ne doit pas bouger
 * quand on passe de l'accueil au salon, puis du salon à la première donne. Ce
 * sont les objets (ardoise, chaises, cartes) qui arrivent autour de lui.
 *
 * En partie, l'écran de jeu publie la case du pli et le tapis l'entoure. Hors
 * de la table, on prend la case que la table aura à cette taille de fenêtre :
 * celle qu'on a déjà vue (retenue par taille de fenêtre), sinon une prévision
 * tirée de la mise en page de la table (`screens/Table.tsx`), mesurée sous
 * Playwright de 1024 × 768 à 2560 × 1440. Si la mise en page de la table
 * change, la prévision dérive de quelques pixels jusqu'à la première partie,
 * qui la corrige.
 *
 * Module pur : pas de React, pas de canvas — le décor et le salon le lisent
 * tous les deux, et il se teste sans navigateur.
 */

import type { Rect } from './scene.js';

/** Téléphone : le décor resserre tout. */
export function estMobile(W: number): boolean {
  return W < 640;
}

/** La taille des objets du HUD suit la hauteur de la scène (bornée). */
export function kScene(W: number, H: number): number {
  return estMobile(W) ? 1 : Math.max(0.8, Math.min(1.3, H / 900));
}

/** Le tapis autour de la case du pli : il déborde un peu, jamais jusqu'aux sièges. */
export function tapisAutourDuPli(pli: Rect, W: number, H: number): Rect {
  const mob = estMobile(W);
  const k = kScene(W, H);
  const cx = pli.x + pli.w / 2;
  const cy = pli.y + pli.h / 2;
  // Le tapis couvre l'emprise du pli avec de la marge, et s'étire en largeur
  // comme un vrai tapis.
  const h = mob ? Math.min(pli.h + 30, H * 0.5) : Math.min(H * 0.62, 560 * k, pli.h + 20 * k);
  const w = mob ? W - 14 : Math.min(W * 0.6, 900 * k, Math.max(pli.w + 60 * k, h * 1.5));
  return { x: cx - w / 2, y: cy - h / 2, w, h };
}

/* ── La case du pli, vue d'avance ───────────────────────────────────────── */

/** La rangée du siège d'en face, au-dessus de la case (px, toutes tailles). */
const HAUT_DE_CASE = 121.5;

/**
 * La case du pli que la table aura à cette taille, ou `null` quand la table
 * n'est pas une table d'ordinateur à trois colonnes (téléphone, fenêtre basse).
 *
 * Largeur : la grille de la table fait au plus 84 rem, moins ses marges
 * (2 × 12 px) et ses deux colonnes de siège (2 × 15 rem). Hauteur : ce qui
 * reste entre la rangée du siège d'en face et le pied (bandeau du tour et
 * main), qui grandit avec l'échelle des cartes de la table.
 */
export function caseDuPliPrevue(W: number, H: number): Rect | null {
  if (W < 700 || H < 560) return null;
  const w = Math.min(W, 1344) - 504;
  if (w < 200) return null;
  const pied = W < 1100 ? 261.5 : 129.5 + 0.1893 * Math.max(666, Math.min(H, 1078));
  const h = H - HAUT_DE_CASE - pied;
  if (h < 120) return null;
  return { x: (W - w) / 2, y: HAUT_DE_CASE, w, h };
}

/* ── La mémoire des cases vues ──────────────────────────────────────────── */

const CLE = 'belotom.tapis.v1';
let memoire: Record<string, Rect> | null = null;

function lireMemoire(): Record<string, Rect> {
  if (memoire) return memoire;
  memoire = {};
  try {
    const brut = globalThis.localStorage?.getItem(CLE);
    const lu = brut ? (JSON.parse(brut) as unknown) : null;
    if (lu && typeof lu === 'object') memoire = lu as Record<string, Rect>;
  } catch {
    // Stockage absent ou illisible : la prévision suffit.
  }
  return memoire;
}

/** La table a publié sa case : on la retient pour cette taille de fenêtre. */
export function retenirPli(W: number, H: number, pli: Rect): void {
  if (estMobile(W)) return;
  const m = lireMemoire();
  const cle = `${W}x${H}`;
  const r = { x: Math.round(pli.x), y: Math.round(pli.y), w: Math.round(pli.w), h: Math.round(pli.h) };
  const avant = m[cle];
  if (avant && avant.x === r.x && avant.y === r.y && avant.w === r.w && avant.h === r.h) return;
  m[cle] = r;
  // Quelques tailles suffisent : on garde les douze dernières.
  const cles = Object.keys(m);
  for (const vieille of cles.slice(0, Math.max(0, cles.length - 12))) delete m[vieille];
  try {
    globalThis.localStorage?.setItem(CLE, JSON.stringify(m));
  } catch {
    // Pas de stockage : la mémoire vit le temps de la page.
  }
}

/** Pour les tests : la mémoire sera relue depuis le stockage. */
export function oublierPlis(): void {
  memoire = null;
}

/**
 * Le tapis hors de la table (accueil, salon) : exactement celui de la partie
 * à venir. Sans case prévisible (téléphone, fenêtre basse), le tapis se pose
 * au milieu de l'écran.
 */
export function tapisDeLaSalle(W: number, H: number): Rect {
  const vue = estMobile(W) ? null : lireMemoire()[`${W}x${H}`];
  const pli = vue ?? caseDuPliPrevue(W, H);
  if (pli) return tapisAutourDuPli(pli, W, H);
  const mob = estMobile(W);
  const k = kScene(W, H);
  const w = mob ? W - 14 : Math.min(W * 0.6, 900 * k);
  const h = mob ? H * 0.5 : Math.min(H * 0.6, 560 * k);
  return { x: W / 2 - w / 2, y: H * 0.5 - h / 2, w, h };
}
