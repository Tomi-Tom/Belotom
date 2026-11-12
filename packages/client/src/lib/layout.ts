/** Placement des sièges à l'écran et dimensions des cartes. */

import { useEffect, useRef, useState } from 'react';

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
  /**
   * Écart de centre à centre entre deux cartes voisines de l'éventail.
   *
   * C'est la vraie mesure de l'interface tactile : la tranche visible d'une
   * carte couverte, donc la cible qu'il faut atteindre du pouce pour la
   * désigner. Elle est calculée à partir de la largeur de l'écran, et non
   * déduite d'un pourcentage de la carte, parce que c'est elle qui doit tenir
   * un plancher et pas l'inverse.
   */
  step: number;
  /**
   * Ouverture totale de l'éventail, en degrés.
   *
   * Elle n'est pas décorative : une carte inclinée occupe plus large que sa
   * largeur, et ce sont les deux cartes des bouts qui sortaient de l'écran —
   * cinq pixels à 390, huit à 430, la tranche du dernier trèfle coupée net.
   * L'ouverture se règle donc sur le jeu qui reste une fois les huit cartes
   * posées : le galbe cède avant le contenu.
   */
  fanSpread: number;
  /** Largeur d'une carte posée au centre. */
  trick: number;
  /** Largeur d'un dos de carte adverse. */
  back: number;
  /** Largeur d'une carte dans l'encart « dernier pli ». */
  mini: number;
  compact: boolean;
  /** Sous 360 px, même la tuile d'atout doit perdre son libellé texte. */
  ultraCompact: boolean;
  /**
   * Écran plus haut que large ou pas : sur un pouce, ce n'est pas la même
   * table. En paysage de téléphone, la hauteur devient la ressource rare et
   * tout ce qui se consulte doit se replier.
   */
  short: boolean;
  /** Aucun survol disponible : ce qui n'existait qu'au survol doit changer de chemin. */
  coarse: boolean;
}

/** Nombre de cartes d'une main de belote au premier pli. C'est lui qui borne l'éventail. */
const FULL_HAND = 8;

/** Ouverture de l'éventail quand la place ne manque pas. */
const MAX_SPREAD = 38;

/** Rapport hauteur / largeur d'une carte à jouer. */
const CARD_RATIO = 1.42;

/**
 * De combien la carte du bout déborde de sa propre largeur, une fois inclinée.
 *
 * Un rectangle tourné de θ occupe `l·cos θ + h·sin θ` : le débordement est la
 * moitié de la différence, de chaque côté. C'est cette moitié — quatorze pixels
 * à 19 degrés sur une carte de 70 — qui sortait de l'écran, et rien dans le
 * calcul de la largeur ne la voyait.
 */
function tiltOverhang(cardWidth: number, spreadDeg: number): number {
  const theta = ((spreadDeg / 2) * Math.PI) / 180;
  const tilted = cardWidth * Math.cos(theta) + cardWidth * CARD_RATIO * Math.sin(theta);
  return (tilted - cardWidth) / 2;
}

/**
 * La plus grande ouverture qui tienne encore dans l'écran.
 *
 * On descend par crans de deux degrés jusqu'à ce que l'éventail, débordement
 * compris, rentre dans la largeur disponible. Zéro est une réponse acceptable :
 * un éventail à plat sur un écran de 360 px reste parfaitement lisible, alors
 * qu'une carte coupée par le bord ne l'est pas.
 */
export function fitSpread(screenWidth: number, cardWidth: number, step: number): number {
  const fan = step * (FULL_HAND - 1) + cardWidth;
  const slack = (screenWidth - fan) / 2;
  for (let spread = MAX_SPREAD; spread > 0; spread -= 2) {
    if (tiltOverhang(cardWidth, spread) <= slack) return spread;
  }
  return 0;
}

/**
 * Dimensions des cartes selon la place disponible.
 *
 * La main locale prime : c'est elle qu'on lit à chaque tour, et ses index de
 * coin doivent rester déchiffrables sans se pencher. Sa largeur est bornée par
 * l'encombrement de l'éventail — huit cartes qui se chevauchent occupent
 * `7 × step + hand` de large — et cela doit tenir dans l'écran le plus étroit de
 * chaque palier : 390 px en mobile, 700 en tablette.
 */
const DESKTOP: Metrics = {
  hand: 132,
  step: 76,
  fanSpread: MAX_SPREAD,
  trick: 112,
  back: 60,
  mini: 50,
  compact: false,
  ultraCompact: false,
  short: false,
  coarse: false,
};
const TABLET: Metrics = {
  hand: 110,
  step: 64,
  fanSpread: MAX_SPREAD,
  trick: 94,
  back: 50,
  mini: 44,
  compact: false,
  ultraCompact: false,
  short: false,
  coarse: false,
};

export function useMetrics(): Metrics {
  const [metrics, setMetrics] = useState<Metrics>(() => pick(window.innerWidth, window.innerHeight));
  useEffect(() => {
    const onResize = () => setMetrics(pick(window.innerWidth, window.innerHeight));
    window.addEventListener('resize', onResize);
    // L'orientation change la hauteur avant que `resize` ne parte sur certains
    // navigateurs : on écoute les deux, la mesure est idempotente.
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);
  return metrics;
}

/** Vrai quand le pointeur ne survole pas : doigt, stylet, télécommande. */
function noHover(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(hover: none)').matches;
}

export function pick(width: number, height: number): Metrics {
  const coarse = noHover();
  /*
   * Une fenêtre basse et large — un petit portable, une fenêtre de bureau
   * réduite, 844 × 390. La disposition de téléphone y empilait barre, marque
   * et encart sur la moitié de la hauteur : les sièges se chevauchaient et la
   * main sortait de l'écran. C'est une table d'ordinateur en réduction : trois
   * colonnes, cartes réglées sur la hauteur, et tout ce qui peut se mettre en
   * ligne s'y met (`short`).
   */
  if (width >= 700 && height < 560 && width > height) {
    return { ...scaled(DESKTOP, Math.max(0.42, height / 780), width, coarse), short: true };
  }

  if (width >= 700 && height >= 560) {
    const tablet = width < 1100;
    return scaled(tablet ? TABLET : DESKTOP, tablet ? Math.min(1, height / 900) : desktopScale(height), width, coarse);
  }

  /*
   * Sur téléphone, l'éventail est dimensionné à l'envers : on part de la place
   * qu'il y a, on la partage entre huit cartes, et la taille de la carte en
   * découle. L'ancienne largeur fixe de 66 px laissait une tranche de 38 px par
   * carte — sous le plancher du pouce, et sans rapport avec l'écran réel.
   *
   * `8 - 1` écarts plus une carte entière occupent la largeur utile ; en posant
   * la carte à 1,62 écart, cela fait 8,62 écarts à répartir. Le résultat tombe
   * à 43,4 px sur un iPhone de 390 px : c'est le maximum arithmétique pour huit
   * cartes sur cette largeur, et c'est pour cela que la carte désignée se lève
   * avant d'être jouée (voir `Hand`).
   *
   * On arrondit **vers le haut** : la tranche est un plancher tactile, pas une
   * moyenne. Arrondir 43,4 à 43 faisait manquer le plancher de 44 px d'un seul
   * pixel, et l'audit mobile le voyait — l'éventail reste dans l'écran, les
   * tests de largeur le vérifient.
   */
  const usable = Math.min(width, 560) - 16;
  const step = Math.ceil(Math.max(30, Math.min(52, usable / (FULL_HAND - 1 + 1.62))));
  // En paysage de téléphone la hauteur commande : une carte qui tient en
  // largeur mais mange le tiers de l'écran en hauteur enterre le tapis.
  const hand = Math.round(Math.min(step * 1.62, (height * 0.3) / CARD_RATIO));
  const trick = Math.round(Math.min(hand * 0.9, (height * 0.22) / CARD_RATIO));
  return {
    hand,
    step,
    // L'ouverture se calcule en dernier, sur les tailles réellement rendues :
    // c'est la seule variable qu'on accepte de sacrifier, parce qu'elle décide
    // du galbe et non de ce qu'on lit ou de ce qu'on touche.
    fanSpread: fitSpread(width, hand, step),
    trick,
    back: Math.round(trick * 0.62),
    // L'index d'une carte fait 0,235 de sa largeur : sous 47 px, il passait
    // sous les 11 px et cœur et carreau se confondaient.
    mini: Math.max(47, Math.round(trick * 0.54)),
    compact: true,
    ultraCompact: width < 360,
    short: height < 560,
    coarse,
  };
}

/**
 * Sur un écran d'ordinateur, c'est la hauteur qui commande.
 *
 * Les cartes étaient taillées pour 900 px de haut. Un 16:9 courant en a 720 ou
 * 810 : la main seule en prenait le tiers et il restait soixante-dix pixels au
 * pli. On règle donc toute la table sur la hauteur — un peu plus grande sur un
 * 1080p, plus petite sur un 720p — pour que le tapis garde sa place.
 */
export function desktopScale(height: number): number {
  return Math.min(1.1, Math.max(0.68, height / 980));
}

/** Plus petite carte du dernier pli dont l'index reste lisible (≥ 11 px). */
export const MINI_MIN = 48;

function scaled(base: Metrics, k: number, width: number, coarse: boolean): Metrics {
  const hand = Math.round(base.hand * k);
  const step = Math.round(base.step * k);
  return {
    ...base,
    hand,
    step,
    fanSpread: Math.min(base.fanSpread, fitSpread(width, hand, step)),
    trick: Math.round(base.trick * k),
    back: Math.round(base.back * k),
    mini: Math.max(MINI_MIN, Math.round(base.mini * k)),
    coarse,
  };
}

/**
 * Ramène une taille préférée à ce que le conteneur mesuré permet.
 *
 * `containerWidth`/`containerHeight` valent 0 tant que la mesure n'est pas
 * encore arrivée (premier rendu, avant le premier passage du
 * `ResizeObserver`) : dans ce cas, on rend la préférence telle quelle plutôt
 * que de l'écraser à zéro et de faire disparaître le tapis une frame durant.
 */
export function clampBoxSize(
  preferred: number,
  containerWidth: number,
  containerHeight: number,
): number {
  const limits = [preferred];
  if (containerWidth > 0) limits.push(containerWidth);
  if (containerHeight > 0) limits.push(containerHeight);
  return Math.min(...limits);
}

/**
 * Géométrie du pli posé : la boîte, la largeur des cartes, leur écartement.
 *
 * Les quatre cartes sont écartées du centre de `reach`, et chacune déborde
 * encore de sa demi-hauteur (ou demi-largeur, un peu plus une fois inclinée).
 * L'emprise réelle du pli est donc d'environ 3,35 largeurs de carte de côté,
 * et c'est elle — pas une boîte de 3,2 largeurs dont les cartes sortaient — que
 * la case doit contenir. Si la case est plus petite, ce sont les cartes qui
 * rapetissent.
 */
export const TRICK_FOOTPRINT = 3.35;
const TRICK_REACH = { x: 1.02, y: 0.94 };

export function trickGeometry(
  preferredCard: number,
  containerWidth: number,
  containerHeight: number,
): { box: number; card: number; reach: { x: number; y: number } } {
  const box = clampBoxSize(preferredCard * TRICK_FOOTPRINT, containerWidth, containerHeight);
  const card = box / TRICK_FOOTPRINT;
  return { box, card, reach: { x: card * TRICK_REACH.x, y: card * TRICK_REACH.y } };
}

/**
 * Éventail de la main locale : angle et décalage vertical de chaque carte.
 *
 * `step` est la donnée d'entrée, pas une conséquence : le chevauchement se
 * déduit de l'écart voulu entre deux cartes, pour que la tranche exposée reste
 * la cible qu'on a décidée quelle que soit la taille de la carte.
 */
export function fanTransform(
  index: number,
  count: number,
  width: number,
  step: number,
  maxSpread: number = MAX_SPREAD,
) {
  if (count <= 1) return { angle: 0, lift: 0, offset: 0 };
  const spread = Math.min(maxSpread, count * 5.4);
  const angle = count === 1 ? 0 : -spread / 2 + (spread * index) / (count - 1);
  const lift = Math.abs(angle) * (width / 104) * 0.85;
  // Une main entamée s'étale un peu — jamais assez pour que l'éventail change
  // de forme en cours de donne, assez pour que les dernières cartes soient plus
  // faciles à viser que les huit du début.
  const spaced = Math.min(step * 1.3, (step * (FULL_HAND - 1)) / Math.max(1, count - 1));
  const overlap = Math.max(0, width - Math.min(width * 0.94, Math.max(step, spaced)));
  return { angle, lift, offset: overlap };
}

/**
 * Mesure en continu la taille d'un élément, pour dimensionner ce qu'il
 * contient plutôt que l'inverse — c'est l'inverse qui produisait le
 * débordement du pli : une boîte fixe posée dans une rangée qui pouvait être
 * plus courte qu'elle.
 */
export function useElementSize<T extends HTMLElement>(): [
  React.RefObject<T | null>,
  { width: number; height: number },
] {
  const ref = useRef<T | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const node = ref.current;
    if (!node || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      const box = entry?.contentRect;
      if (box) setSize({ width: box.width, height: box.height });
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return [ref, size];
}
