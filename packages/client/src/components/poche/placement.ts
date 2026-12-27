/**
 * Où vont les cartes, sur un téléphone. Module pur : des nombres en entrée,
 * des nombres en sortie.
 *
 * La main n'est plus un éventail de huit tranches de 44 px : elle se tient sur
 * deux rangs. Quatre cartes par rang, c'est une cible de la largeur d'une
 * carte presque entière, et un index qu'on lit sans se pencher. Le rang de
 * devant sort un peu par le bas de l'écran, comme une vraie main tenue : le
 * bas d'une carte ne dit rien.
 */

export const RAPPORT = 1.42;
/** Le plancher du pouce. */
export const POUCE = 44;
/** Emprise du pli : trois cartes un tiers de côté (voir `lib/layout.ts`). */
const EMPRISE_PLI = 3.35;

export interface MesuresPoche {
  largeur: number;
  hauteur: number;
  /** Téléphone couché : la main tient sur un rang, l'action passe à droite. */
  couche: boolean;
  /** Largeur d'une carte de ma main. */
  carte: number;
  /** Largeur offerte à la main. */
  main: number;
  /** Ce que le rang de derrière laisse voir au-dessus du rang de devant. */
  bande: number;
  /** Hauteur visible de la main : elle ne change pas de toute la donne. */
  hauteurMain: number;
  /** Largeur souhaitée d'une carte du pli ; la case peut la réduire. */
  pli: number;
}

const borne = (min: number, valeur: number, max: number): number =>
  Math.max(min, Math.min(max, valeur));

export function mesuresPoche(largeur: number, hauteur: number): MesuresPoche {
  const couche = largeur > hauteur;
  if (couche) {
    const main = Math.min(largeur - 200, 700);
    const carte = Math.round(borne(62, Math.min((hauteur * 0.32) / RAPPORT, main / 7), 104));
    return {
      largeur,
      hauteur,
      couche,
      carte,
      main,
      bande: 0,
      hauteurMain: Math.round(carte * RAPPORT * 0.8),
      pli: Math.round(carte * 1.05),
    };
  }
  const main = Math.min(largeur, 520) - 12;
  // Quatre cartes qui se recouvrent d'un dixième, et la main ne prend jamais
  // plus d'un tiers de l'écran : le tapis passe avant.
  const parLargeur = (main / 4.12) * 1.12;
  const parHauteur = (hauteur * 0.31) / (RAPPORT * 1.18);
  const carte = Math.round(borne(64, Math.min(parLargeur, parHauteur), 128));
  const bande = Math.round(Math.max(POUCE + 3, carte * RAPPORT * 0.38));
  return {
    largeur,
    hauteur,
    couche,
    carte,
    main,
    bande,
    hauteurMain: Math.round(bande + carte * RAPPORT * 0.8),
    pli: Math.round(Math.min((largeur - 14) / EMPRISE_PLI, carte * 1.08)),
  };
}

export interface PlaceCarte {
  /** Coin haut-gauche de la carte, dans le repère de la main. */
  x: number;
  y: number;
  angle: number;
  /** 0 : rang de derrière ; 1 : rang de devant. */
  rang: 0 | 1;
}

/** Une carte par place, dans l'ordre de la main triée. */
export function placerMain(nombre: number, m: MesuresPoche): PlaceCarte[] {
  if (nombre <= 0) return [];
  const ecartMax = m.carte * (m.couche ? 0.94 : 0.9);
  const ecartUnRang = nombre > 1 ? (m.main - m.carte) / (nombre - 1) : 0;
  const unRang = m.couche || nombre <= 4 || ecartUnRang >= POUCE + 4;

  const rang = (n: number, y: number, numero: 0 | 1): PlaceCarte[] => {
    const ecart = n > 1 ? Math.min(ecartMax, (m.main - m.carte) / (n - 1)) : 0;
    const gauche = (m.main - (ecart * (n - 1) + m.carte)) / 2;
    return Array.from({ length: n }, (_, i) => {
      const t = i - (n - 1) / 2;
      return {
        x: gauche + ecart * i,
        // Un arc à peine marqué : la main se tient, elle ne s'aligne pas.
        y: y + t * t * (m.couche ? 0.5 : 1.3),
        angle: t * (m.couche ? 0.9 : 1.6),
        rang: numero,
      };
    });
  };

  if (unRang) return rang(nombre, m.couche ? 0 : m.bande * 0.5, 1);
  const devant = Math.min(4, Math.ceil(nombre / 2));
  return [...rang(nombre - devant, 0, 0), ...rang(devant, m.bande, 1)];
}

/** Un geste de carte, du doigt posé au doigt levé. */
export interface TraceGeste {
  dx: number;
  dy: number;
  /** Vitesse verticale des derniers instants, en px/ms (négative vers le haut). */
  vy: number;
}

/** Montée au-delà de laquelle lâcher la carte la joue. */
export const SEUIL_POSE = 72;

/** La carte est-elle portée jusqu'au tapis ? */
export function carteAuTapis({ dy }: Pick<TraceGeste, 'dy'>): boolean {
  return dy <= -SEUIL_POSE;
}

/**
 * Le doigt se lève : la carte est-elle jouée ? Portée au tapis, oui. Lancée
 * d'un coup sec vers le haut, aussi — mais un glissement de côté ou une carte
 * ramenée vers soi ne partent jamais.
 */
export function gesteJoue({ dx, dy, vy }: TraceGeste): boolean {
  if (vy > 0.35) return false;
  if (carteAuTapis({ dy })) return true;
  return dy <= -38 && vy <= -0.55 && Math.abs(dy) > Math.abs(dx) * 1.3;
}
