/**
 * Réglages d'animation, en un seul endroit.
 *
 * Les ressorts disent comment une chose bouge. Les temps de lecture — combien
 * de temps un état reste à l'écran avant que le suivant ne s'applique — ne
 * sont pas ici : ils viennent de `@belotom/engine` (`pacing.ts`), que le
 * serveur lit aussi. Un ramassage de pli plus long que le temps où ce pli est
 * affiché serait coupé en plein vol.
 *
 * Les pauses ne sont pas de la décoration : une couleur d'atout annoncée, une
 * belote, un pli qui bascule sont des informations qu'il faut le temps de
 * lire. On les tient volontairement à l'écran.
 */

import type { Transition } from 'motion/react';

export const SPRING = {
  /**
   * Une carte de ma main qui bouge sous mon doigt : survol, levée, retour à sa
   * place dans l'éventail. C'est moi qui le déclenche : réponse immédiate
   * (≈ 0,25 s) et sans rebond — amortissement presque critique. L'ancien
   * réglage (620/30) dépassait de 10 % et faisait trembler l'éventail.
   */
  card: { type: 'spring', stiffness: 560, damping: 44 },
  /** Vol d'une carte adverse vers le centre de la table : posé, lisible. */
  flight: { type: 'spring', stiffness: 280, damping: 26 },
  /**
   * Ma carte, du doigt au tapis : c'est moi qui la lance, elle part tout de
   * suite et arrive sans rebond (≈ 0,25 s, amortissement presque critique).
   */
  play: { type: 'spring', stiffness: 520, damping: 42 },
  /**
   * Une carte servie, du paquet à une main : lancée d'un geste sec, elle
   * file droit et se pose avec un soupçon de dépassement (≈ 0,3 s).
   */
  deal: { type: 'spring', stiffness: 360, damping: 30 },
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
 * Où en est un pli complet maintenu au centre : la quatrième carte se pose
 * (`land`), le pli se lit (`read`), il se regroupe vers le gagnant (`gather`).
 * Le ramassage (`collect` dans `TRICK_PHASES`) se joue ensuite dans la couche
 * de vol, une fois le pli rendu au tapis.
 *
 * Les durées ne vivent pas ici : `TRICK_PHASES`, `DISPLAY_HOLD` et
 * `BID_BUBBLE_MS` viennent de `@belotom/engine` (`pacing.ts`), la seule source
 * que le serveur lit aussi pour décider quand un robot joue.
 */
export type TrickPhase = 'land' | 'read' | 'gather';

/**
 * Les cris de table (`components/TableCries.tsx`), en millisecondes depuis
 * l'application de l'envoi qui les porte.
 */
export const CRY = {
  /** La carte qui coupe finit de se poser avant que l'autocollant ne claque. */
  delay: 380,
  /** « Coupé ! », « Surcoupe ! » : un cri bref. */
  coupe: 950,
  /** « Dix de der » : il part avec la lecture du dernier pli. */
  dixDeDer: 1250,
  /** « Capot ! » attend que le dernier pli soit lu. */
  capotDelay: 600,
  capot: 1700,
} as const;

/**
 * L'annonce de la belote en plein écran (`components/BeloteAnnonce.tsx`).
 * Ses durées viennent du moteur (`BELOTE_PHASES`) : la partie l'attend.
 * Ici, seulement ses temps internes, comptés depuis son apparition.
 */
export const BELOTE_ANNONCE = {
  /**
   * Le tampon touche le papier : « Belote ! » finit de s'abattre (180 + 300),
   * « Rebelote ! » plus tôt (100 + 260). C'est là que sonne le verre.
   */
  impact: { belote: 480, rebelote: 360 },
  /** L'annonce s'efface sur la fin de sa durée, sans la dépasser. */
  sortie: 240,
} as const;

/**
 * L'axe z, en une seule table.
 *
 * Chaque chose posée sur la table a une hauteur, et cette hauteur se lit
 * ici, nulle part ailleurs : un `z-index` écrit « au jugé » dans un composant
 * finit toujours par passer sous un autre écrit au jugé ailleurs. L'ordre est
 * celui d'une vraie table, du feutre vers l'oeil :
 *
 *   tapis < tas de plis < cartes du pli (par ordre de pose) < mains adverses
 *   < ma main < carte survolée < carte tenue < objets du HUD < cartes en vol
 *   < bulles d'annonce < fenêtres < messages système < aide.
 *
 * La couche de vol vient juste au-dessus du HUD : une carte qui voyage est
 * tenue en l'air, au-dessus de tout ce qui est posé, et elle doit pouvoir
 * atterrir *dans* un objet du HUD (l'encart du dernier pli) sans passer sous
 * son fond. Elle reste sous les bulles et les fenêtres, qui parlent au joueur.
 *
 * Les valeurs vivent aussi en CSS, sous la forme `--z-<nom>` (voir
 * `applyZTokens`) : la feuille de style lit la même table que le code.
 */
export const Z = {
  /** Le feutre et ce qui y est imprimé : filigrane d'atout, liseré du tour. */
  table: 0,
  /** Les plis déjà ramassés, en tas devant leur équipe. */
  trickPile: 10,
  /** Première carte du pli ; les suivantes s'empilent par ordre de pose. */
  trick: 20,
  /** Les dos des adversaires, et leurs sièges. */
  opponentHands: 30,
  /** Ma main, mon siège et le bandeau du tour. */
  myHand: 40,
  /** La carte qu'on survole, au-dessus de ses voisines. */
  hovered: 50,
  /** La carte levée au doigt, en attente de son second appui. */
  held: 60,
  /** Score, atout, dernier pli, panneau d'enchères : les objets qu'on consulte. */
  hud: 70,
  /** Toute carte en trajet : jouée, ramassée, distribuée. */
  flight: 75,
  /** Ce qu'un joueur dit : « Passe », « Je prends », « Belote ! », la prise. */
  bubbles: 80,
  /** Fin de donne, fin de partie, pause : ce qui interrompt la table. */
  modals: 100,
  /** Messages système et état de la connexion. */
  system: 110,
  /** L'aide, qu'on ouvre précisément devant une question posée. */
  help: 120,
  /** « Tournez le téléphone » : tant qu'il est là, rien d'autre ne compte. */
  rotate: 130,
} as const;

export type ZLayer = keyof typeof Z;

/** Hauteur de la n-ième carte posée dans le pli : la dernière est au-dessus. */
export const zTrickCard = (order: number): number => Z.trick + order;

/** Hauteur d'une carte de ma main selon son rang dans l'éventail. */
export const zHandCard = (index: number): number => Z.myHand + 1 + index;

/** Le nom CSS d'un calque : `--z-myHand` pour `Z.myHand`. */
export const zVar = (layer: ZLayer): string => `--z-${layer}`;

/**
 * Publie la table en variables CSS sur l'élément racine, pour que la feuille
 * de style n'ait jamais à recopier un nombre.
 */
export function applyZTokens(root: HTMLElement = document.documentElement): void {
  for (const [layer, value] of Object.entries(Z)) {
    root.style.setProperty(zVar(layer as ZLayer), String(value));
  }
}

/** Durée du tressautement d'une carte refusée, en millisecondes. */
export const REFUSAL_SHAKE_MS = 420;

/** Durées de vie des messages éphémères, en millisecondes. */
export const ANNOUNCEMENT_MS = 2200;
export const NOTICE_MS = 3600;
/**
 * Un panneau qui occupe le centre de l'écran s'efface un peu avant sa pause :
 * celle du contrat, la plus longue (`DISPLAY_HOLD.contract`, 1 600 ms).
 * La belote et la rebelote portent leur propre durée, celle du moteur.
 */
export const SPOTLIGHT_MS = 1400;
