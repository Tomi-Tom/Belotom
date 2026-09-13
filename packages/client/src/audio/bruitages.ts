/**
 * Les bruits de la dernière table. Chacun est décrit par ce qu'il imite :
 * « la carte claque » est un clic sec suivi d'un souffle court de feutre,
 * « le verre » est deux partiels aigus qui s'éteignent vite. Aucun ne dépasse
 * une seconde et demie, et aucun n'est un fichier : tout est synthétisé.
 */

import { bruitBlanc, bus, reveiller } from './moteur.js';

interface Note {
  hz: number;
  quand: number;
  duree: number;
  volume: number;
  forme?: OscillatorType;
}

function jouerNotes(notes: readonly Note[]): void {
  const ctx = reveiller();
  const sortie = bus();
  if (!ctx || !sortie) return;
  const t0 = ctx.currentTime;
  for (const note of notes) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = note.forme ?? 'triangle';
    osc.frequency.setValueAtTime(note.hz, t0 + note.quand);
    gain.gain.setValueAtTime(0, t0 + note.quand);
    gain.gain.linearRampToValueAtTime(note.volume, t0 + note.quand + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + note.quand + note.duree);
    osc.connect(gain);
    gain.connect(sortie);
    osc.start(t0 + note.quand);
    osc.stop(t0 + note.quand + note.duree + 0.02);
  }
}

function jouerSouffle(
  quand: number,
  duree: number,
  volume: number,
  de: number,
  vers: number,
): void {
  const ctx = reveiller();
  const sortie = bus();
  if (!ctx || !sortie) return;
  const t0 = ctx.currentTime + quand;
  const source = ctx.createBufferSource();
  source.buffer = bruitBlanc(ctx);
  const filtre = ctx.createBiquadFilter();
  filtre.type = 'bandpass';
  filtre.frequency.setValueAtTime(de, t0);
  filtre.frequency.exponentialRampToValueAtTime(Math.max(40, vers), t0 + duree);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(volume, t0 + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duree);
  source.connect(filtre);
  filtre.connect(gain);
  gain.connect(sortie);
  source.start(t0);
  source.stop(t0 + duree + 0.05);
}

/** Geste 1 : la carte claque sur le feutre. */
export function claque(): void {
  jouerNotes([{ hz: 720, quand: 0, duree: 0.05, volume: 0.14, forme: 'square' }]);
  jouerSouffle(0, 0.07, 0.05, 2200, 500);
}

/** Geste 2 : le pli se ramasse à la main. */
export function ramasse(): void {
  jouerSouffle(0, 0.18, 0.045, 900, 300);
}

/** Geste 3 : la lampe se penche — annonce du contrat. */
export function annonce(): void {
  jouerNotes([
    { hz: 392, quand: 0, duree: 0.4, volume: 0.1 },
    { hz: 494, quand: 0.06, duree: 0.4, volume: 0.09 },
  ]);
}

/** Geste 6 : Belote et rebelote — le tintement de deux verres. */
export function verre(): void {
  jouerNotes([
    { hz: 1760, quand: 0, duree: 0.6, volume: 0.06, forme: 'sine' },
    { hz: 2637, quand: 0.02, duree: 0.5, volume: 0.045, forme: 'sine' },
  ]);
}

/** Geste 7 : le capot — la salle s'assombrit. */
export function capot(): void {
  jouerNotes([{ hz: 220, quand: 0, duree: 0.8, volume: 0.1, forme: 'sawtooth' }]);
  jouerSouffle(0, 0.9, 0.04, 1600, 120);
}
