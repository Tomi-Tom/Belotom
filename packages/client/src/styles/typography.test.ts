/**
 * Les polices, comme la palette : une donnée statique du fichier de style.
 *
 * Le test garde aussi le P2 mesuré à l'audit — vingt fichiers de police
 * livrés (latin, latin-ext, grec, cyrillique, vietnamien × woff/woff2) pour
 * une interface entièrement française.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

describe('typographie « dernière table »', () => {
  it('charge les trois polices retenues, en latin seulement', () => {
    const css = readFileSync(join(process.cwd(), 'src/styles/index.css'), 'utf8');
    expect(css).toContain('Bricolage+Grotesque');
    expect(css).toContain('Instrument+Serif');
    expect(css).toContain('DM+Mono');
    expect(css).toContain('subset=latin');
    expect(css).not.toContain('@fontsource');
  });
});
