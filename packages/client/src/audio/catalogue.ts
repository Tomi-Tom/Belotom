/**
 * Le jeu de sons de la table, tel que Tom l'a choisi à l'oreille.
 *
 * Recopié de `public/sounds/manifeste.json` (le pack livré avec ses licences)
 * pour ne pas charger un JSON de plus au premier geste : chaque moment du jeu,
 * ses prises (fichier, gain conseillé en dB) et l'écart de hauteur toléré.
 * Tous les fichiers existent en `.ogg` (Opus) et en `.m4a` (AAC, repli Safari).
 */

export type Moment =
  | 'carte-jouee'
  | 'distribution'
  | 'ramasse'
  | 'annonce-prise'
  | 'belote'
  | 'capot'
  | 'battage'
  | 'dix-de-der'
  | 'passe'
  | 'victoire'
  | 'defaite'
  | 'ambiance';

export interface FicheMoment {
  /** Les prises du moment : nom de fichier sans extension, gain conseillé en dB. */
  fichiers: readonly (readonly [string, number])[];
  /** Variation aléatoire de hauteur, en pourcents (0 : son long, joué tel quel). */
  hauteurPct: number;
  boucle?: boolean;
}

export const CATALOGUE: Record<Moment, FicheMoment> = {
  'carte-jouee': { fichiers: [['carte-jouee-1', -5.0], ['carte-jouee-2', 1.2], ['carte-jouee-3', -1.5], ['carte-jouee-4', -0.3]], hauteurPct: 3 },
  distribution: { fichiers: [['distribution-1', -8.3], ['distribution-2', -8.5], ['distribution-3', -7.3], ['distribution-4', -4.6]], hauteurPct: 3 },
  ramasse: { fichiers: [['ramasse-1', -2.7], ['ramasse-2', -0.1], ['ramasse-3', -2.9], ['ramasse-4', -5.7]], hauteurPct: 3 },
  'annonce-prise': { fichiers: [['annonce-prise-1', -3.0], ['annonce-prise-2', 2.0], ['annonce-prise-3', -3.0]], hauteurPct: 3 },
  belote: { fichiers: [['belote', -6.2]], hauteurPct: 3 },
  capot: { fichiers: [['capot', -2.3]], hauteurPct: 0 },
  battage: { fichiers: [['battage', -1.7]], hauteurPct: 0 },
  'dix-de-der': { fichiers: [['dix-de-der-1', -3.3], ['dix-de-der-2', -0.9], ['dix-de-der-3', -0.7], ['dix-de-der-4', 1.8]], hauteurPct: 3 },
  passe: { fichiers: [['passe', -6.4]], hauteurPct: 3 },
  victoire: { fichiers: [['victoire', 2.0]], hauteurPct: 0 },
  defaite: { fichiers: [['defaite', -4.9]], hauteurPct: 0 },
  ambiance: { fichiers: [['ambiance', -20.0]], hauteurPct: 0, boucle: true },
};

/** Les sons qui servent dans la seconde : chargés d'abord. */
export const PRIORITAIRES: readonly Moment[] = ['carte-jouee', 'distribution', 'ramasse'];

/** La rebelote rejoue la belote trois demi-tons plus haut, sans autre variation. */
export const REBELOTE_CENTS = 300;
