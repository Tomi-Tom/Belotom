/**
 * Ce que la table dit au décor : où est posé le tapis, qui a la main.
 *
 * Le décor (bois, tapis, lampe) vit sous tous les écrans et ne connaît pas la
 * partie. L'écran de jeu lui publie deux choses, en coordonnées de fenêtre :
 * la case du pli, autour de laquelle le tapis est posé, et le siège actif,
 * vers lequel glisse la seconde lumière. Rien d'autre ne passe par ici.
 *
 * Hors de la table, personne ne publie rien : le décor pose le tapis là où la
 * table le posera (`tapis.ts`), et le salon s'installe autour. Seul le salon
 * du téléphone, qui défile, donne son tapis tel quel (`tapis`).
 */

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface Scene {
  /** La case du pli ; `null` hors de la table (accueil, salon). */
  pli: Rect | null;
  /** Un tapis imposé tel quel, sans marge (salon du téléphone) ; sinon `null`. */
  tapis: Rect | null;
  /** Le siège qui a la main ; `null` quand personne ne l'a. */
  actif: Point | null;
}

let scene: Scene = { pli: null, tapis: null, actif: null };
const abonnes = new Set<() => void>();

export function lireScene(): Scene {
  return scene;
}

function proche(a: Rect | Point | null, b: Rect | Point | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  const ra = a as Partial<Rect>;
  const rb = b as Partial<Rect>;
  return (
    Math.abs(a.x - b.x) < 1 &&
    Math.abs(a.y - b.y) < 1 &&
    Math.abs((ra.w ?? 0) - (rb.w ?? 0)) < 1 &&
    Math.abs((ra.h ?? 0) - (rb.h ?? 0)) < 1
  );
}

export function publierScene(partiel: Partial<Scene>): void {
  const suivante = { ...scene, ...partiel };
  if (
    proche(suivante.pli, scene.pli) &&
    proche(suivante.tapis, scene.tapis) &&
    proche(suivante.actif, scene.actif)
  )
    return;
  scene = suivante;
  for (const f of abonnes) f();
}

export function abonnerScene(f: () => void): () => void {
  abonnes.add(f);
  return () => abonnes.delete(f);
}
