/**
 * Les bruits de la dernière table — de vrais sons, enregistrés.
 *
 * Kenney (Casino Audio) pour les gestes de cartes, Freesound pour les verres,
 * le battage, la salle ; tout est CC0 (voir `public/sounds/LICENCES.md`). Ce
 * module ne dit que *quoi* jouer ; la banque (`banque.ts`) dit *comment*.
 *
 * Chaque geste porte le siège de celui qui le fait : le son vient de sa place
 * (panoramique léger), comme à une vraie table.
 */

import { bus, contexte, deverrouiller } from '@tombp/arcade';

import type { Seat } from '@belotom/engine';

import { positionOf, type Position } from '../lib/layout.js';
import { creerBanque, type Banque, type EntreeJournal } from './banque.js';
import { REBELOTE_CENTS } from './catalogue.js';

/** Gauche et droite à peine écartées : on situe, on ne joue pas au ping-pong. */
const PAN: Record<Position, number> = { bottom: 0, top: 0, left: -0.4, right: 0.4 };

/** D'où vient un geste, vu de ma place. */
export function panDe(seat: Seat, mySeat: Seat | null | undefined): number {
  if (mySeat === null || mySeat === undefined) return 0;
  return PAN[positionOf(seat, mySeat)];
}

declare global {
  interface Window {
    /** Journal des sons joués, rempli seulement s'il existe (vérification Playwright). */
    __belotomSons?: (EntreeJournal & { horodatage: number })[];
  }
}

function baseDesSons(): string {
  const base = (import.meta.env?.BASE_URL as string | undefined) ?? '/';
  return `${base.endsWith('/') ? base : `${base}/`}sounds/`;
}

let banque: Banque | null = null;

function laBanque(): Banque {
  banque ??= creerBanque({
    contexte,
    sortie: bus,
    charger: async (url) => {
      const reponse = await fetch(url);
      if (!reponse.ok) throw new Error(`${url} : ${reponse.status}`);
      return reponse.arrayBuffer();
    },
    base: baseDesSons(),
    maintenant: () => performance.now(),
    aleatoire: Math.random,
    differer: (travail) => {
      const ric = (globalThis as { requestIdleCallback?: (f: () => void, o?: object) => void })
        .requestIdleCallback;
      if (ric) ric(travail, { timeout: 1500 });
      else setTimeout(travail, 200);
    },
    journal: (entree) => {
      if (typeof window !== 'undefined' && window.__belotomSons) {
        window.__belotomSons.push({ ...entree, horodatage: performance.now() });
      }
    },
  });
  return banque;
}

/** Pour les tests : repart d'une banque neuve. */
export function oublierBanque(): void {
  banque = null;
}

/**
 * Au premier geste : ouvre le contexte (dans le gestionnaire même, sans rien
 * d'asynchrone avant — iOS l'exige) et lance le chargement.
 */
export function eveillerSons(): void {
  if (!deverrouiller()) return;
  void laBanque().precharger();
}

/**
 * Écoute le premier geste de la page. L'accueil ne charge rien : c'est
 * l'appui, n'importe lequel, qui ouvre la salle.
 */
export function armerPremierGeste(cible: Window = window): void {
  const surGeste = (): void => {
    eveillerSons();
    for (const type of TYPES) cible.removeEventListener(type, surGeste, true);
  };
  const TYPES = ['pointerdown', 'keydown', 'touchend'] as const;
  for (const type of TYPES) cible.addEventListener(type, surGeste, true);
}

/** Une carte se pose sur le tapis. */
export function carteJouee(pan = 0): void {
  laBanque().jouer('carte-jouee', { pan });
}

/** Une carte servie atterrit dans une main. */
export function distribution(pan = 0): void {
  laBanque().jouer('distribution', { pan });
}

/** Le pli est poussé vers son gagnant. */
export function ramasse(pan = 0): void {
  laBanque().jouer('ramasse', { pan });
}

/** Le dernier pli rapporte ses dix points : les jetons s'entrechoquent. */
export function dixDeDer(pan = 0, retard = 0): void {
  laBanque().jouer('dix-de-der', { pan, retard });
}

/** Un joueur prend : il pose son jeton. */
export function prise(pan = 0): void {
  laBanque().jouer('annonce-prise', { pan });
}

/** Un joueur passe : un toc sur le bois. */
export function passe(pan = 0): void {
  laBanque().jouer('passe', { pan });
}

/** Belote, puis rebelote — le même tintement, trois demi-tons plus haut. */
export function belote(etape: 'belote' | 'rebelote', pan = 0): void {
  laBanque().jouer('belote', etape === 'rebelote' ? { pan, cents: REBELOTE_CENTS } : { pan });
}

/** Le paquet est battu : une nouvelle donne commence. */
export function battage(): void {
  laBanque().jouer('battage');
}

/** Les huit plis : la salle réagit, puis se tait un instant. */
export function capot(): void {
  const b = laBanque();
  b.jouer('capot');
  b.assourdirAmbiance(-6, 2);
}

export function victoire(): void {
  laBanque().jouer('victoire');
}

export function defaite(): void {
  laBanque().jouer('defaite');
}

/** Allume ou éteint l'ambiance de salle (elle attend son fichier s'il le faut). */
export function ambiance(active: boolean): void {
  laBanque().ambiance(active);
}
