/**
 * Les cartes en vol.
 *
 * Une carte qui change de place — de la main au pli, du pli à l'encart du
 * dernier pli, du paquet à une main — ne voyage plus « à l'intérieur » de sa
 * destination. Elle le faisait par l'animation partagée de Motion (`layoutId`) :
 * pendant tout le trajet, la carte était déjà rendue à l'arrivée dans le DOM, et
 * prenait donc la hauteur de l'arrivée. Une carte jouée passait ainsi sous sa
 * propre main, un pli ramassé sous le bandeau, un pli rangé sous les dos
 * adverses.
 *
 * Désormais, le trajet se fait dans une couche à part, au-dessus de la table
 * (`Z.flight`, voir `FlightLayer`) :
 *
 * 1. Quand une carte quitte un endroit, son point de départ est noté
 *    (`useFlightSource` : à son démontage, on relève où elle était).
 * 2. Quand elle apparaît ailleurs, l'arrivée reste cachée et une copie vole du
 *    départ à l'arrivée dans la couche de vol (`useFlightLanding`).
 * 3. À l'atterrissage, la copie disparaît et la vraie carte se montre, à sa
 *    place, dans le même rendu.
 *
 * Les deux bouts se retrouvent par une clé (`<donne>:<carte>`). Le départ et
 * l'arrivée se font dans le même rendu React : les démontages passent avant les
 * montages, donc le départ est toujours noté avant que l'arrivée ne le cherche.
 */

import { useLayoutEffect, useRef, type RefObject } from 'react';
import type { Transition } from 'motion/react';
import { create } from 'zustand';

import type { Card as CardId } from '@belotom/engine';

/** Où se trouve une carte à l'écran : son centre, sa largeur, son inclinaison. */
export interface Anchor {
  cx: number;
  cy: number;
  width: number;
  rotate: number;
}

/**
 * Relève l'ancre d'un élément tel qu'il est peint.
 *
 * Le centre se lit sur la boîte englobante : il ne bouge pas quand la carte
 * tourne. La largeur et l'angle, eux, se lisent sur la matrice de
 * transformation — la boîte d'une carte inclinée est plus large que la carte.
 */
export function anchorOf(element: Element): Anchor {
  const box = element.getBoundingClientRect();
  const { scale, rotate } = readTransform(element);
  const base = element instanceof HTMLElement ? element.offsetWidth : box.width;
  return {
    cx: box.left + box.width / 2,
    cy: box.top + box.height / 2,
    width: (base || box.width) * scale,
    rotate,
  };
}

function readTransform(element: Element): { scale: number; rotate: number } {
  const value = typeof getComputedStyle === 'function' ? getComputedStyle(element).transform : '';
  const match = /^matrix(3d)?\(([^)]+)\)$/.exec(value ?? '');
  if (!match) return { scale: 1, rotate: 0 };
  const numbers = match[2]!.split(',').map(Number);
  const a = numbers[0] ?? 1;
  const b = numbers[1] ?? 0;
  return { scale: Math.hypot(a, b) || 1, rotate: (Math.atan2(b, a) * 180) / Math.PI };
}

/**
 * Un départ ne vaut que pour l'arrivée qui le suit dans le même rendu. Au-delà
 * de ce délai il est périmé : une carte jouée à nouveau plus tard, ou relevée
 * deux fois par le mode strict de React en développement, ne doit pas voler
 * depuis une place qu'elle a quittée depuis longtemps.
 */
const ORIGIN_TTL_MS = 1200;

const origins = new Map<string, { anchor: Anchor; at: number }>();

const now = (): number =>
  typeof performance !== 'undefined' ? performance.now() : Date.now();

export function rememberOrigin(key: string, anchor: Anchor): void {
  origins.set(key, { anchor, at: now() });
}

/**
 * Départs « vivants » : une carte encore à l'écran qui va partir sans être
 * démontée tout de suite — la retourne, dans le panneau d'enchères qui
 * s'efface. On la mesure au moment où son arrivée la réclame, et on la cache :
 * c'est sa copie qui part.
 */
const liveSources = new Map<string, Element>();

export function takeOrigin(key: string): Anchor | undefined {
  const entry = origins.get(key);
  origins.delete(key);
  if (entry && now() - entry.at <= ORIGIN_TTL_MS) return entry.anchor;
  const live = liveSources.get(key);
  if (live?.isConnected) {
    liveSources.delete(key);
    const anchor = anchorOf(live);
    if (live instanceof HTMLElement) live.style.visibility = 'hidden';
    return anchor;
  }
  return undefined;
}

/** Déclare une carte à l'écran comme point de départ possible (voir `liveSources`). */
export function useLiveSource(ref: RefObject<Element | null>, key: string | null): void {
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || key === null) return;
    liveSources.set(key, element);
    return () => {
      if (liveSources.get(key) === element) liveSources.delete(key);
    };
  }, [ref, key]);
}

/** Pour les tests. */
export function forgetOrigins(): void {
  origins.clear();
  liveSources.clear();
}

export interface Flight {
  id: number;
  /** Face montrée à l'arrivée ; `null` pour un dos. */
  face: CardId | null;
  from: Anchor;
  to: Anchor;
  /** La carte part de dos et se retourne en route. */
  flip?: boolean;
  /** L'inverse : elle part de face et arrive de dos (une carte qui rejoint un jeu adverse). */
  hide?: boolean;
  /** Attente avant le départ, en secondes. */
  delay?: number;
  transition?: Transition;
  /** Liseré d'atout sur la copie, pour qu'elle ressemble à ce qui arrive. */
  trump?: boolean;
  /**
   * Le contact : la carte touche sa place pour la première fois. C'est le
   * moment du bruit — `onLand` attend que le ressort se soit tout à fait
   * calmé, ce qui s'entend en retard.
   */
  onTouch?: () => void;
  onLand?: () => void;
}

interface FlightStore {
  flights: Flight[];
  launch: (flight: Omit<Flight, 'id'>) => number;
  land: (id: number) => void;
  /** Annule tout : une redonne, une sortie de table. */
  clear: () => void;
}

let sequence = 0;

export const useFlights = create<FlightStore>((set, get) => ({
  flights: [],
  launch: (flight) => {
    sequence += 1;
    const id = sequence;
    set((state) => ({ flights: [...state.flights, { ...flight, id }] }));
    return id;
  },
  land: (id) => {
    const flight = get().flights.find((candidate) => candidate.id === id);
    if (!flight) return;
    set((state) => ({ flights: state.flights.filter((candidate) => candidate.id !== id) }));
    flight.onLand?.();
  },
  clear: () => {
    const pending = get().flights;
    set({ flights: [] });
    for (const flight of pending) flight.onLand?.();
  },
}));

/**
 * Note le point de départ d'une carte quand elle quitte l'écran.
 *
 * Le nettoyage d'un effet de mise en page passe avant que React ne retire le
 * nœud du document : la carte est encore à sa place, on peut la mesurer.
 */
export function useFlightSource(ref: RefObject<Element | null>, key: string): void {
  useLayoutEffect(() => {
    const element = ref.current;
    return () => {
      if (element?.isConnected) rememberOrigin(key, anchorOf(element));
    };
  }, [ref, key]);
}

export interface LandingOptions {
  /** D'où partir quand aucun départ n'a été noté (une carte adverse, un paquet). */
  fallback?: () => Anchor | null;
  face: CardId | null;
  flip?: boolean;
  delay?: number;
  transition?: Transition;
  trump?: boolean;
  /** Faux pour arriver sans voler (reprise de partie, mouvement réduit). */
  enabled?: boolean;
  /** La copie touche sa place (voir `Flight.onTouch`). */
  onTouch?: () => void;
  onLand?: () => void;
}

/**
 * Fait arriver une carte en vol à la place de l'élément `ref`.
 *
 * L'élément est caché le temps du vol et se montre à l'atterrissage. Le hook
 * ne vole qu'une fois par élément : le mode strict de React rejoue les effets,
 * et une carte ne doit pas partir deux fois.
 */
export function useFlightLanding(
  ref: RefObject<HTMLElement | null>,
  key: string,
  options: LandingOptions,
): void {
  const started = useRef<string | null>(null);
  const latest = useRef(options);
  latest.current = options;

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || started.current === key) return;
    started.current = key;
    const opts = latest.current;
    if (opts.enabled === false) {
      takeOrigin(key);
      return;
    }
    const origin = takeOrigin(key);
    const from = origin ?? opts.fallback?.() ?? null;
    if (!from) return;
    const to = anchorOf(element);
    if (Math.hypot(from.cx - to.cx, from.cy - to.cy) < 2) return;
    element.style.visibility = 'hidden';
    useFlights.getState().launch({
      face: opts.face,
      from,
      to,
      // Une carte qui part d'une place connue est déjà face visible ; seule
      // celle qui sort d'un paquet ou d'un jeu adverse se retourne en route.
      flip: origin ? false : opts.flip,
      delay: origin ? 0 : opts.delay,
      transition: opts.transition,
      trump: opts.trump,
      onTouch: () => latest.current.onTouch?.(),
      onLand: () => {
        element.style.visibility = '';
        latest.current.onLand?.();
      },
    });
  }, [ref, key]);
}

/** L'ancre d'un élément repéré par un attribut, ou rien s'il n'est pas à l'écran. */
export function anchorBySelector(selector: string, width?: number): Anchor | null {
  if (typeof document === 'undefined') return null;
  const element = document.querySelector(selector);
  if (!element) return null;
  const anchor = anchorOf(element);
  return width === undefined ? anchor : { ...anchor, width, rotate: 0 };
}
