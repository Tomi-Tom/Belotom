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

  it('déclare les polices avant toute autre règle', () => {
    const css = readFileSync(join(process.cwd(), 'src/styles/index.css'), 'utf8');
    // Un `@import` placé après la moindre règle est jeté silencieusement par
    // PostCSS : le fichier source contenait bien l'adresse, le bundle construit
    // ne la contenait pas, et la table tournait en police système sans que rien
    // ne le dise. `@import 'tailwindcss'` déroule des règles — il doit donc
    // venir après celui des polices.
    const premier = css.search(/^@import/m);
    const tailwind = css.indexOf("@import 'tailwindcss'");
    expect(css.slice(premier, premier + 60)).toContain('fonts.googleapis.com');
    expect(premier).toBeLessThan(tailwind);
  });
});
