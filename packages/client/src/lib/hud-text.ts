/** Traduction pure de l'avancement de partie en texte du HUD. */

export interface ProgressInput {
  dealNumber: number;
  trickNumber: number;
  phase: 'bidding' | 'playing' | 'over';
  targetScore: number;
  forcedJack: boolean;
}

export interface ProgressText {
  donne: string;
  pli: string | null;
  cible: string;
  valetForce: string | null;
}

export function progressText(input: ProgressInput): ProgressText {
  return {
    donne: `Donne ${input.dealNumber}`,
    pli: input.phase === 'playing' ? `pli ${Math.min(input.trickNumber, 8)}/8` : null,
    cible: `jusqu’à ${input.targetScore}`,
    valetForce: input.forcedJack ? 'valet forcé' : null,
  };
}
