/**
 * Le retour sous le doigt. iOS l'ignore : une vibration accompagne toujours
 * quelque chose qui se voit, elle ne le remplace jamais.
 */

function vibrer(motif: number | number[]): void {
  try {
    navigator.vibrate?.(motif);
  } catch {
    // Refusé par le navigateur : le geste se voit quand même.
  }
}

/** La carte passe le bord du tapis : si on lâche, elle est jouée. */
export const toucherSeuil = (): void => vibrer(9);
/** La carte claque sur le tapis. */
export const toucherPose = (): void => vibrer(16);
/** Carte interdite ici : deux petits coups secs. */
export const toucherRefus = (): void => vibrer([22, 45, 22]);
