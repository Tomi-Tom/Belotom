/**
 * L'ambiance de salle : des murmures de café, en boucle, très bas.
 *
 * Active par défaut — c'est elle qui fait de l'écran une salle — mais à peine
 * perceptible (−20 dB sous un fichier déjà à −30 LUFS, une quinzaine de dB
 * sous les cartes). Le réglage se mémorise par appareil, et le volume de la
 * collection s'y applique comme au reste : couper le son la coupe aussi.
 */

import { useEffect, useSyncExternalStore } from 'react';

import { ambiance } from './bruitages.js';

export const CLE_AMBIANCE = 'belotom.ambiance';

const abonnes = new Set<() => void>();

export function lireAmbiance(): boolean {
  try {
    return globalThis.localStorage?.getItem(CLE_AMBIANCE) !== 'non';
  } catch {
    return true;
  }
}

export function ecrireAmbiance(active: boolean): void {
  try {
    globalThis.localStorage?.setItem(CLE_AMBIANCE, active ? 'oui' : 'non');
  } catch {
    /* stockage refusé : le réglage vaut pour la session */
  }
  for (const abonne of abonnes) abonne();
}

function abonner(rappel: () => void): () => void {
  abonnes.add(rappel);
  return () => abonnes.delete(rappel);
}

/** Le réglage, et de quoi le changer. */
export function useReglageAmbiance(): [boolean, (active: boolean) => void] {
  const active = useSyncExternalStore(abonner, lireAmbiance, () => true);
  return [active, ecrireAmbiance];
}

/**
 * Fait tourner l'ambiance tant que la table est à l'écran, que le réglage le
 * permet et que l'onglet est visible.
 */
export function useAmbianceDeSalle(): void {
  const [active] = useReglageAmbiance();
  useEffect(() => {
    const appliquer = (): void => ambiance(active && !document.hidden);
    appliquer();
    document.addEventListener('visibilitychange', appliquer);
    return () => {
      document.removeEventListener('visibilitychange', appliquer);
      ambiance(false);
    };
  }, [active]);
}
