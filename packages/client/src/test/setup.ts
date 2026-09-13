/**
 * Ce que le socle commun (`@tombp/arcade/test`) ne pose pas, et que cette
 * table demande.
 *
 * La doublure d'`AudioContext` du paquet sait fabriquer un oscillateur, un
 * gain, un filtre — pas un tampon : or les souffles de feutre de cette table
 * partent d'un tampon de bruit blanc. On complète la doublure plutôt que de
 * garder un `createBuffer` de secours dans le code qui joue.
 */

// Le socle du paquet importe déjà ces matcheurs à l'exécution, mais depuis un
// fichier hors du `tsconfig` de la table : sans cet import-ci, `tsc` ne voit
// pas `toBeInTheDocument` et refuse les tests de rendu déjà écrits.
import '@testing-library/jest-dom/vitest';

interface ContexteFactice {
  sampleRate?: number;
  createBuffer?: (canaux: number, longueur: number, taux: number) => AudioBuffer;
}

const prototype = (globalThis as { AudioContext?: { prototype: ContexteFactice } }).AudioContext
  ?.prototype;

if (prototype && typeof prototype.createBuffer !== 'function') {
  prototype.sampleRate = 48_000;
  prototype.createBuffer = (canaux, longueur) =>
    ({
      numberOfChannels: canaux,
      length: longueur,
      getChannelData: () => new Float32Array(longueur),
    }) as unknown as AudioBuffer;
}
