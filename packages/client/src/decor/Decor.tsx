/**
 * Le décor du Bistrot : la table de chêne, le tapis, la lampe.
 *
 * Trois couches, du bois vers l'oeil (rapport « HUD et 3D », B.1) :
 *
 * 1. la table, peinte une fois (`peinture.ts`) et redessinée seulement quand
 *    la fenêtre change de taille ou le tapis de place ;
 * 2. la lumière — cuite dans la table au palier bas, halo CSS qui glisse vers
 *    le joueur actif au palier moyen, vrai relief éclairé par un shader au
 *    palier haut (`table-gl.ts`, chargé à la demande) ;
 * 3. les cartes et les objets du HUD, en DOM, au-dessus (les écrans).
 *
 * Le décor ne connaît pas la partie : l'écran de jeu lui publie la case du
 * pli et le siège actif (`scene.ts`). Il ne capte aucun clic.
 */

import { useEffect, useRef, useSyncExternalStore } from 'react';

import { useQualite, type Palier } from '../lib/qualite/index.js';
import { majOmbres } from './ombres.js';
import { calque, cuireLumiere, LUMIERE, peindre, tuileGrain, type Geometrie } from './peinture.js';
import { abonnerScene, lireScene, type Point, type Rect, type Scene } from './scene.js';
import { estMobile, kScene, retenirPli, tapisAutourDuPli, tapisDeLaSalle } from './tapis.js';
import type { TableGl } from './table-gl.js';

/** Taille de la scène : la fenêtre entière. Le tapis : voir `tapis.ts`. */
function geometrie(scene: Scene): Geometrie {
  const W = window.innerWidth;
  const H = window.innerHeight;
  const mob = estMobile(W);
  const k = kScene(W, H);
  let tapis: Rect;
  if (scene.tapis && scene.tapis.w > 40 && scene.tapis.h > 40) {
    tapis = scene.tapis;
  } else if (scene.pli && scene.pli.w > 40 && scene.pli.h > 40) {
    tapis = tapisAutourDuPli(scene.pli, W, H);
    // La salle posera le tapis au même endroit la prochaine fois.
    retenirPli(W, H, scene.pli);
  } else {
    tapis = tapisDeLaSalle(W, H);
  }
  const lampe = { x: tapis.x + tapis.w / 2, y: tapis.y + tapis.h / 2 - (mob ? 30 : 60 * k) };
  return { W, H, mob, k, tapis, lampe };
}

function cle(G: Geometrie, palier: Palier): string {
  const t = G.tapis;
  return [G.W, G.H, Math.round(t.x), Math.round(t.y), Math.round(t.w), Math.round(t.h), palier].join(':');
}

export function Decor() {
  const { palier, mouvement } = useQualite();
  const scene = useSyncExternalStore(abonnerScene, lireScene, lireScene);
  const tex = useRef<HTMLCanvasElement>(null);
  const glCanvas = useRef<HTMLCanvasElement>(null);
  const halo = useRef<HTMLDivElement>(null);
  const grain = useRef<HTMLDivElement>(null);
  const lueur = useRef<HTMLDivElement>(null);
  const glRef = useRef<TableGl | null>(null);
  const geo = useRef<Geometrie | null>(null);
  const cuite = useRef<string>('');
  const lumiere = useRef({
    lampe: { x: 0, y: 0, z: LUMIERE.hauteur },
    siege: { x: 0, y: 0 },
    pointeur: null as Point | null,
    sale: true,
  });
  const etat = useRef({ palier, mouvement, actif: scene.actif });
  etat.current = { palier, mouvement, actif: scene.actif };

  // La cuisson : à chaque changement de taille, de tapis ou de palier.
  useEffect(() => {
    let annule = false;
    let minuterie: ReturnType<typeof setTimeout> | null = null;
    /* Une cuisson est asynchrone (police, bruits) : si une seconde part
       pendant que la première attend, seule la dernière a le droit de poser
       sa table. Sans ce numéro, une cuisson lente finissait après la
       suivante et remettait l'ancien tapis. */
    let tour = 0;
    const cuire = async () => {
      const moi = ++tour;
      const G = geometrie(lireScene());
      // La taille des objets du HUD suit celle de la scène ; les objets posés
      // sur le tapis (le paquet de l'accueil) lisent sa place.
      const racine = document.documentElement.style;
      racine.setProperty('--k', G.k.toFixed(3));
      racine.setProperty('--tapis-x', `${Math.round(G.tapis.x)}px`);
      racine.setProperty('--tapis-y', `${Math.round(G.tapis.y)}px`);
      racine.setProperty('--tapis-w', `${Math.round(G.tapis.w)}px`);
      racine.setProperty('--tapis-h', `${Math.round(G.tapis.h)}px`);
      const k = cle(G, palier);
      if (k === cuite.current) return;
      geo.current = G;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const echelle = palier === 'bas' ? 0.5 : dpr;
      const [A, a] = calque(G.W, G.H, echelle);
      let cartes: { h: HTMLCanvasElement; s: HTMLCanvasElement } | null = null;
      let h: CanvasRenderingContext2D | null = null;
      let s: CanvasRenderingContext2D | null = null;
      if (palier === 'haut') {
        const [Hc, hx] = calque(G.W, G.H, echelle);
        const [Sc, sx] = calque(G.W, G.H, echelle);
        cartes = { h: Hc, s: Sc };
        h = hx;
        s = sx;
      }
      // L'impression du tapis est en Ultra : on attend la police, sinon le
      // canvas l'écrit dans la police de secours, une fois pour toutes.
      await Promise.all([document.fonts?.load('22px Ultra'), document.fonts?.ready]).catch(() => undefined);
      await peindre({ a, h, s }, G);
      if (annule || moi !== tour) return;
      cuite.current = k;
      const L = lumiere.current;
      if (L.lampe.x === 0 && L.lampe.y === 0) {
        L.lampe.x = G.lampe.x;
        L.lampe.y = G.lampe.y;
      }
      if (palier === 'haut' && cartes) {
        if (!glRef.current && glCanvas.current) {
          const { creerTableGl } = await import('./table-gl.js');
          if (annule || moi !== tour) return;
          glRef.current = creerTableGl(glCanvas.current);
        }
        if (glRef.current) {
          glRef.current.charger({ a: A, h: cartes.h, s: cartes.s }, G.W, G.H);
          L.sale = true;
          document.documentElement.dataset.decor = 'gl';
          return;
        }
      }
      // Paliers bas et moyen (ou pas de WebGL) : la lumière est cuite.
      cuireLumiere(a, G);
      const c = tex.current;
      if (!c) return;
      c.width = A.width;
      c.height = A.height;
      c.getContext('2d')?.drawImage(A, 0, 0);
      document.documentElement.dataset.decor = 'cuit';
    };
    const planifier = (ms: number) => {
      if (minuterie !== null) clearTimeout(minuterie);
      // Sans canvas 2D (jsdom, navigateur très ancien), le fond uni suffit.
      minuterie = setTimeout(() => void cuire().catch(() => undefined), ms);
    };
    planifier(0);
    const surTaille = () => planifier(180);
    window.addEventListener('resize', surTaille);
    const desabonner = abonnerScene(() => planifier(120));
    return () => {
      annule = true;
      if (minuterie !== null) clearTimeout(minuterie);
      window.removeEventListener('resize', surTaille);
      desabonner();
      cuite.current = '';
    };
  }, [palier]);

  // Le grain : une tuile, fabriquée une fois.
  useEffect(() => {
    if (grain.current) grain.current.style.backgroundImage = `url(${tuileGrain()})`;
  }, []);

  // Le siège actif : halo (moyen), lueur en fondu (bas), lumière basse (haut).
  useEffect(() => {
    const p = scene.actif;
    const G = geo.current;
    const cible = p ?? (G ? G.lampe : { x: window.innerWidth / 2, y: window.innerHeight / 2 });
    if (halo.current && palier === 'moyen') {
      halo.current.style.transform = `translate(${Math.round(cible.x)}px, ${Math.round(cible.y)}px)`;
    }
    if (lueur.current) {
      lueur.current.style.transform = `translate(${Math.round(cible.x)}px, ${Math.round(cible.y)}px)`;
      lueur.current.dataset.on = p ? 'true' : 'false';
    }
    lumiere.current.sale = true;
  }, [scene.actif, palier]);

  // Le pointeur : la lampe le suit un peu, au palier haut et à la souris.
  useEffect(() => {
    if (palier !== 'haut') return;
    const fin = window.matchMedia?.('(pointer: fine)').matches ?? false;
    if (!fin) return;
    const surMouvement = (e: PointerEvent) => {
      lumiere.current.pointeur = { x: e.clientX, y: e.clientY };
    };
    const surSortie = () => {
      lumiere.current.pointeur = null;
    };
    window.addEventListener('pointermove', surMouvement, { passive: true });
    document.addEventListener('pointerleave', surSortie);
    return () => {
      window.removeEventListener('pointermove', surMouvement);
      document.removeEventListener('pointerleave', surSortie);
      lumiere.current.pointeur = null;
    };
  }, [palier]);

  // La boucle : seulement au palier haut, et ne redessine que si la lumière
  // bouge. Aux autres paliers, les ombres des cartes se recalent sans hâte.
  useEffect(() => {
    let id = 0;
    let derniereOmbre = 0;
    let dernierGrain = 0;
    const t0 = performance.now();
    if (palier !== 'haut') {
      const minuterie = setInterval(() => {
        const G = geo.current;
        if (G) majOmbres(G.lampe);
      }, 450);
      return () => clearInterval(minuterie);
    }
    const pas = (now: number) => {
      id = requestAnimationFrame(pas);
      const G = geo.current;
      const L = lumiere.current;
      const { mouvement: mv, actif } = etat.current;
      if (!G) return;
      const t = (now - t0) / 1000;
      const immobile = mv === 'reduit';
      const base = G.lampe;
      const cible = L.pointeur
        ? { x: base.x + (L.pointeur.x - base.x) * 0.55, y: base.y + (L.pointeur.y - base.y) * 0.55 }
        : { x: base.x + (immobile ? 0 : Math.sin(t * 0.8) * 8), y: base.y + (immobile ? 0 : Math.cos(t * 0.55) * 4) };
      const kk = immobile ? 1 : 0.12;
      const nx = L.lampe.x + (cible.x - L.lampe.x) * kk;
      const ny = L.lampe.y + (cible.y - L.lampe.y) * kk;
      const siegeCible = actif ?? base;
      const sx = L.siege.x + (siegeCible.x - L.siege.x) * (immobile ? 1 : 0.08);
      const sy = L.siege.y + (siegeCible.y - L.siege.y) * (immobile ? 1 : 0.08);
      const bouge =
        Math.abs(nx - L.lampe.x) + Math.abs(ny - L.lampe.y) + Math.abs(sx - L.siege.x) + Math.abs(sy - L.siege.y) > 0.3;
      L.lampe.x = nx;
      L.lampe.y = ny;
      L.siege.x = sx;
      L.siege.y = sy;
      if (bouge || L.sale) {
        glRef.current?.dessiner(L.lampe, L.siege);
        if (halo.current) halo.current.style.transform = `translate(${nx.toFixed(1)}px, ${ny.toFixed(1)}px)`;
        L.sale = false;
      }
      if (now - derniereOmbre > 170) {
        derniereOmbre = now;
        majOmbres(L.lampe);
      }
      if (!immobile && grain.current && now - dernierGrain > 100) {
        dernierGrain = now;
        grain.current.style.transform = `translate(${(Math.random() * 128 - 64) | 0}px, ${(Math.random() * 128 - 64) | 0}px)`;
      }
    };
    id = requestAnimationFrame(pas);
    return () => cancelAnimationFrame(id);
  }, [palier]);

  useEffect(() => () => glRef.current?.liberer(), []);

  return (
    <div className="decor" aria-hidden="true">
      <canvas ref={tex} className="decor__tex" />
      <canvas ref={glCanvas} className="decor__gl" />
      <div ref={lueur} className="decor__lueur" />
      <div ref={halo} className="decor__halo" />
      <div className="decor__vignette" />
      <div ref={grain} className="decor__grain" />
    </div>
  );
}
