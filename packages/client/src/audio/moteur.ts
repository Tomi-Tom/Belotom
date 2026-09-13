/**
 * L'atelier sonore de la table — branché sur le contexte du cadre commun.
 *
 * Le plan prévoyait un `AudioContext` propre à Belotom, sur le modèle de
 * Tartopom. Depuis, `@tombp/arcade` en porte un, partagé : un onglet n'a droit
 * qu'à un petit nombre de contextes, et le volume de l'utilisateur (clé
 * `tombp.volume`) est déjà appliqué sur son bus maître. Ouvrir le nôtre à côté
 * aurait donné une table dont le son ne suit pas le bouton de son.
 *
 * Il ne reste donc ici que ce que le paquet ne fait pas : le tampon de bruit
 * blanc dont partent les souffles de feutre.
 */

import { bus as busArcade, deverrouiller } from '@tombp/arcade';

/**
 * Déverrouille le contexte partagé — les navigateurs refusent tout son avant
 * un geste. À appeler dans le gestionnaire du geste, sans rien d'asynchrone
 * avant : sur iOS Safari une continuation `await` perd le jeton du geste.
 */
export function reveiller(): AudioContext | null {
  return deverrouiller();
}

/** Le bus de sortie commun, dont le gain suit le volume partagé de l'arcade. */
export function bus(): GainNode | null {
  return busArcade();
}

/** Un tampon de bruit blanc d'une seconde, pour les souffles filtrés. */
export function bruitBlanc(ctx: AudioContext): AudioBuffer {
  const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  return buffer;
}
