/**
 * La table des calques z : un seul ordre, et personne pour le contourner.
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { applyZTokens, Z, zHandCard, zTrickCard } from './tokens.js';

const SRC = join(process.cwd(), 'src');

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path);
    return /\.(tsx|css)$/.test(name) && !/\.test\./.test(name) ? [path] : [];
  });
}

describe('calques z', () => {
  it("suit l'ordre d'une vraie table, du feutre vers l'oeil", () => {
    const ordre: (keyof typeof Z)[] = [
      'table',
      'trickPile',
      'trick',
      'opponentHands',
      'myHand',
      'hovered',
      'held',
      'hud',
      'flight',
      'bubbles',
      'modals',
      'system',
      'help',
      'rotate',
    ];
    const valeurs = ordre.map((nom) => Z[nom]);
    expect([...valeurs].sort((a, b) => a - b)).toEqual(valeurs);
    expect(new Set(valeurs).size).toBe(valeurs.length);
  });

  it('empile le pli par ordre de pose, sans jamais rejoindre les mains adverses', () => {
    expect(zTrickCard(0)).toBeLessThan(zTrickCard(3));
    expect(zTrickCard(4)).toBeLessThan(Z.opponentHands);
    expect(zHandCard(7)).toBeLessThan(Z.hovered);
    expect(zHandCard(0)).toBeGreaterThan(Z.myHand);
  });

  it('publie chaque calque en variable CSS', () => {
    const racine = document.createElement('div');
    applyZTokens(racine);
    expect(racine.style.getPropertyValue('--z-flight')).toBe(String(Z.flight));
    expect(racine.style.getPropertyValue('--z-help')).toBe(String(Z.help));
  });

  it("n'écrit aucun z-index au jugé dans les composants ni les feuilles de style", () => {
    const fautes: string[] = [];
    for (const path of files(SRC)) {
      const lignes = readFileSync(path, 'utf8').split('\n');
      lignes.forEach((ligne, i) => {
        const ou = `${path.replace(SRC, 'src')}:${i + 1}`;
        // Classes Tailwind `z-10`, `z-[70]`…
        if (/className=.*\bz-(\d|\[)/.test(ligne)) fautes.push(`${ou} ${ligne.trim()}`);
        // `zIndex: 40` en dur.
        if (/zIndex:\s*\d/.test(ligne)) fautes.push(`${ou} ${ligne.trim()}`);
        // CSS : `z-index: 12` hors de l'ordre interne d'une carte.
        if (/z-index:\s*\d/.test(ligne)) {
          const avant = lignes.slice(Math.max(0, i - 20), i).join('\n');
          if (!/\.card--trump::before/.test(avant)) fautes.push(`${ou} ${ligne.trim()}`);
        }
      });
    }
    expect(fautes).toEqual([]);
  });
});
