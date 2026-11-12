/**
 * Un son ne se juge pas dans un test : il se juge à l'oreille, et Tom l'a fait.
 * Ce qu'on vérifie ici, c'est la mécanique autour — quelle prise part, quand,
 * d'où, et ce qui se passe quand un fichier manque ou ne se décode pas — avec
 * un faux contexte audio qui note tout ce qu'on lui demande.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { CompletedTrick, GameEvent } from '@belotom/engine';

import { ANTI_RAFALE_MS, creerBanque, silenceDeTete, type Dependances, type EntreeJournal } from './banque.js';
import { CATALOGUE } from './catalogue.js';

interface FauxSource {
  buffer: FauxTampon | null;
  loop: boolean;
  playbackRate: { value: number };
  connect: ReturnType<typeof vi.fn>;
  start: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
}

interface FauxTampon {
  url: string;
  sampleRate: number;
  length: number;
  getChannelData: () => Float32Array;
}

const texte = (octets: ArrayBuffer): string => new TextDecoder().decode(octets);

/** Un tampon dont l'attaque arrive après `teteS` secondes de silence. */
function tampon(url: string, teteS = 0): FauxTampon {
  const sampleRate = 48_000;
  const donnees = new Float32Array(sampleRate / 2);
  donnees.fill(0.5, Math.round(teteS * sampleRate));
  return { url, sampleRate, length: donnees.length, getChannelData: () => donnees };
}

function fauxContexte(options: { opus?: boolean; teteS?: number } = {}) {
  const sources: FauxSource[] = [];
  const panoramiques: { pan: { value: number } }[] = [];
  const gains: { gain: { value: number; setTargetAtTime: ReturnType<typeof vi.fn> } }[] = [];
  const ctx = {
    state: 'running',
    currentTime: 10,
    sampleRate: 48_000,
    createBufferSource: () => {
      const source: FauxSource = {
        buffer: null,
        loop: false,
        playbackRate: { value: 1 },
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      };
      sources.push(source);
      return source;
    },
    createGain: () => {
      const gain = { gain: { value: 1, setTargetAtTime: vi.fn() }, connect: vi.fn() };
      gains.push(gain);
      return gain;
    },
    createStereoPanner: () => {
      const panoramique = { pan: { value: 0 }, connect: vi.fn() };
      panoramiques.push(panoramique);
      return panoramique;
    },
    decodeAudioData: (octets: ArrayBuffer) => {
      const url = texte(octets);
      if (url.endsWith('.ogg') && options.opus === false) {
        return Promise.reject(new DOMException('Opus inconnu', 'EncodingError'));
      }
      return Promise.resolve(tampon(url, options.teteS));
    },
  };
  return { ctx: ctx as unknown as AudioContext, sources, panoramiques, gains };
}

function banqueDeTest(options: { opus?: boolean; teteS?: number; absents?: string[] } = {}) {
  const faux = fauxContexte(options);
  const charges: string[] = [];
  const journal: EntreeJournal[] = [];
  let horloge = 1000;
  let hasard = 0;
  const dep: Dependances = {
    contexte: () => faux.ctx,
    sortie: () => ({}) as AudioNode,
    charger: (url) => {
      charges.push(url);
      if (options.absents?.some((nom) => url.includes(nom))) return Promise.reject(new Error('404'));
      return Promise.resolve(new TextEncoder().encode(url).buffer as ArrayBuffer);
    },
    base: '/sounds/',
    maintenant: () => horloge,
    aleatoire: () => hasard,
    differer: (travail) => travail(),
    journal: (entree) => journal.push(entree),
  };
  return {
    banque: creerBanque(dep),
    faux,
    charges,
    journal,
    avancer: (ms: number) => (horloge += ms),
    hasard: (valeur: number) => (hasard = valeur),
  };
}

describe('banque de sons — chargement', () => {
  it('ne charge rien tant que personne ne l’a demandé', () => {
    const { charges } = banqueDeTest();
    expect(charges).toHaveLength(0);
  });

  it('charge les sons de cartes avant tout le reste, l’ambiance en dernier', async () => {
    const { banque, charges } = banqueDeTest();
    await banque.precharger();
    const premiers = charges.slice(0, 12).map((url) => url.replace(/^\/sounds\/|-\d\.ogg$/g, ''));
    expect(new Set(premiers)).toEqual(new Set(['carte-jouee', 'distribution', 'ramasse']));
    expect(charges[charges.length - 1]).toBe('/sounds/ambiance.ogg');
    expect(charges.every((url) => url.endsWith('.ogg'))).toBe(true);
  });

  it('se rabat sur le .m4a quand l’Opus ne se décode pas (vieux Safari)', async () => {
    const { banque, charges, journal } = banqueDeTest({ opus: false });
    await banque.precharger();
    expect(banque.etat().format).toBe('m4a');
    expect(charges).toContain('/sounds/battage.m4a');
    expect(charges).not.toContain('/sounds/battage.ogg');
    expect(banque.jouer('battage')).toBe('battage');
    expect(journal[0]?.fichier).toBe('battage');
  });

  it('un fichier introuvable reste muet sans empêcher les autres', async () => {
    const { banque } = banqueDeTest({ absents: ['passe'] });
    await banque.precharger();
    expect(banque.jouer('passe')).toBeNull();
    expect(banque.jouer('battage')).toBe('battage');
  });

  it('saute le silence de tête (délai d’amorce de l’AAC)', () => {
    expect(silenceDeTete(tampon('x', 0.045) as unknown as AudioBuffer)).toBeCloseTo(0.043, 3);
    expect(silenceDeTete(tampon('x', 0) as unknown as AudioBuffer)).toBe(0);
  });
});

describe('banque de sons — jeu', () => {
  it('se tait quand le son n’est pas encore prêt', () => {
    const { banque, faux } = banqueDeTest();
    expect(banque.jouer('carte-jouee')).toBeNull();
    expect(faux.sources).toHaveLength(0);
  });

  it('se tait tant que le contexte n’est pas ouvert', async () => {
    const { banque, faux } = banqueDeTest();
    await banque.precharger();
    (faux.ctx as unknown as { state: string }).state = 'suspended';
    expect(banque.jouer('carte-jouee')).toBeNull();
  });

  it('ne rejoue jamais la même prise deux fois de suite', async () => {
    const { banque, avancer, hasard } = banqueDeTest();
    await banque.precharger();
    const tirages: string[] = [];
    for (let i = 0; i < 40; i += 1) {
      hasard((i * 0.37) % 1);
      avancer(100);
      tirages.push(banque.jouer('carte-jouee')!);
    }
    for (let i = 1; i < tirages.length; i += 1) expect(tirages[i]).not.toBe(tirages[i - 1]);
    expect(new Set(tirages).size).toBe(4);
  });

  it('anti-rafale : un même moment ne rejoue pas à moins de 40 ms', async () => {
    const { banque, avancer } = banqueDeTest();
    await banque.precharger();
    expect(banque.jouer('distribution')).not.toBeNull();
    avancer(ANTI_RAFALE_MS - 1);
    expect(banque.jouer('distribution')).toBeNull();
    // Un autre moment n'est pas concerné.
    expect(banque.jouer('carte-jouee')).not.toBeNull();
    avancer(1);
    expect(banque.jouer('distribution')).not.toBeNull();
  });

  it('varie la hauteur de ±3 % et le volume de −2 à 0 dB', async () => {
    const { banque, faux, avancer, hasard } = banqueDeTest();
    await banque.precharger();
    hasard(0);
    banque.jouer('ramasse');
    avancer(100);
    hasard(0.999_999);
    banque.jouer('ramasse');
    const [grave, aigu] = faux.sources.map((source) => source.playbackRate.value);
    expect(grave).toBeCloseTo(0.97, 4);
    expect(aigu).toBeCloseTo(1.03, 4);
    // ramasse-1 (−2,7 dB) au tirage 0 ; puis, ramasse-1 exclue, la dernière
    // prise (ramasse-4, −5,7 dB) au tirage presque 1, soit −2 dB de plus.
    const gainDb = (gain: number) => 20 * Math.log10(gain);
    const premier = faux.gains[faux.gains.length - 2]!.gain.value;
    const second = faux.gains[faux.gains.length - 1]!.gain.value;
    expect(gainDb(premier)).toBeCloseTo(CATALOGUE.ramasse.fichiers[0]![1], 3);
    expect(gainDb(second)).toBeCloseTo(CATALOGUE.ramasse.fichiers[3]![1] - 2, 3);
  });

  it('ne fait pas varier les sons longs (battage, capot, fin de partie)', async () => {
    const { banque, faux, hasard } = banqueDeTest();
    await banque.precharger();
    hasard(0.9);
    banque.jouer('victoire');
    expect(faux.sources.at(-1)!.playbackRate.value).toBe(1);
  });

  it('rebelote : la belote trois demi-tons plus haut, sans hasard', async () => {
    const { banque, faux, hasard } = banqueDeTest();
    await banque.precharger();
    hasard(0.9);
    banque.jouer('belote', { cents: 300 });
    expect(faux.sources.at(-1)!.playbackRate.value).toBeCloseTo(1.1892, 4);
  });

  it('place le son selon le siège, et démarre après le silence de tête', async () => {
    const { banque, faux } = banqueDeTest({ teteS: 0.045 });
    await banque.precharger();
    banque.jouer('carte-jouee', { pan: -0.4, retard: 0.2 });
    expect(faux.panoramiques.at(-1)!.pan.value).toBe(-0.4);
    const [quand, depuis] = faux.sources.at(-1)!.start.mock.calls[0]!;
    expect(quand).toBeCloseTo(10.2, 6);
    expect(depuis).toBeCloseTo(0.043, 3);
  });

  it('ambiance : en boucle, à −20 dB, démarrée dès que son fichier arrive', async () => {
    const { banque, faux } = banqueDeTest();
    banque.ambiance(true);
    expect(faux.sources).toHaveLength(0);
    await banque.precharger();
    const boucle = faux.sources.find((source) => source.buffer?.url.includes('ambiance'))!;
    expect(boucle.loop).toBe(true);
    const cible = faux.gains.at(-1)!.gain.setTargetAtTime.mock.calls[0]![0] as number;
    expect(20 * Math.log10(cible)).toBeCloseTo(-20, 3);
    banque.ambiance(false);
    expect(boucle.stop).toHaveBeenCalled();
    expect(banque.etat().ambiance).toBe(false);
  });
});

/*
 * Les déclencheurs, de bout en bout : un évènement du moteur entre, un fichier
 * sort du faux contexte. Le cadre commun est remplacé par ce faux contexte.
 */
const faux = vi.hoisted(() => ({ ctx: null as AudioContext | null, sources: [] as { playbackRate: { value: number } }[] }));
vi.mock('@tombp/arcade', () => ({
  contexte: () => faux.ctx,
  bus: () => (faux.ctx ? {} : null),
  deverrouiller: () => faux.ctx,
}));

describe('déclencheurs — évènements → sons', () => {
  let journal: { moment: string; fichier: string; pan: number; retard: number }[];

  beforeEach(async () => {
    vi.resetModules();
    const contexte = fauxContexte();
    faux.ctx = contexte.ctx;
    faux.sources = contexte.sources;
    vi.stubGlobal('fetch', (url: string) =>
      Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(new TextEncoder().encode(url).buffer) }),
    );
    vi.stubGlobal('requestIdleCallback', (travail: () => void) => travail());
    window.__belotomSons = [];
    journal = window.__belotomSons;
    const sons = await import('./bruitages.js');
    sons.eveillerSons();
    // Laisse le chargement (promesses enchaînées) aller au bout.
    for (let i = 0; i < 20; i += 1) await Promise.resolve();
    await new Promise((fini) => setTimeout(fini, 0));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete window.__belotomSons;
  });

  const moments = () => journal.map((entree) => entree.moment);

  it('une étape d’enchères : passe, puis prise du contrat, chacun à sa place', async () => {
    const { sonsDeLEtape } = await import('./declencheurs.js');
    const events: GameEvent[] = [
      { type: 'bid', seat: 1, taken: false, forced: false },
      { type: 'bid', seat: 2, taken: true, suit: 'H', forced: false },
      { type: 'contract', taker: 2, trump: 'H', round: 1, forced: false },
    ];
    sonsDeLEtape(events, 0);
    expect(moments()).toEqual(['passe', 'annonce-prise']);
    // Le siège 1 est à ma droite… vu du siège 0, dans le sens du jeu.
    expect(journal[0]!.pan).not.toBe(0);
    expect(journal[1]!.pan).toBe(0);
  });

  it('belote puis rebelote, la seconde trois demi-tons plus haut', async () => {
    const { sonsDeLEtape } = await import('./declencheurs.js');
    sonsDeLEtape([{ type: 'belote', seat: 3, step: 'belote' }], 0);
    await new Promise((fini) => setTimeout(fini, ANTI_RAFALE_MS + 5));
    sonsDeLEtape([{ type: 'belote', seat: 3, step: 'rebelote' }], 0);
    expect(moments()).toEqual(['belote', 'belote']);
    expect(faux.sources.at(-1)!.playbackRate.value).toBeCloseTo(2 ** (300 / 1200), 4);
  });

  it('une nouvelle donne : on bat les cartes', async () => {
    const { sonsDeLEtape } = await import('./declencheurs.js');
    sonsDeLEtape([{ type: 'deal-start', dealer: 0, turnedCard: '7H' }], 0);
    expect(moments()).toEqual(['battage']);
  });

  it('le valet forcé ne dit pas « passe »', async () => {
    const { sonsDeLEtape } = await import('./declencheurs.js');
    sonsDeLEtape([{ type: 'bid', seat: 1, taken: false, forced: true }], 0);
    expect(moments()).toEqual([]);
  });

  it('un pli regroupé : le ramassage ; au huitième, le dix de der sonne avec son badge', async () => {
    const { sonsDuPli } = await import('./declencheurs.js');
    const pli = (index: number): CompletedTrick => ({ index, leader: 0, cards: [], winner: 1, points: 10 });
    sonsDuPli('land', pli(0), 0);
    sonsDuPli('read', pli(0), 0);
    expect(moments()).toEqual([]);
    sonsDuPli('gather', pli(0), 0);
    expect(moments()).toEqual(['ramasse']);
    sonsDuPli('read', pli(7), 0);
    expect(moments()).toEqual(['ramasse', 'dix-de-der']);
    await new Promise((fini) => setTimeout(fini, ANTI_RAFALE_MS + 5));
    sonsDuPli('gather', pli(7), 0);
    expect(moments()).toEqual(['ramasse', 'dix-de-der', 'ramasse']);
  });

  it('au capot, pas de dix de der : le badge n’est pas montré', async () => {
    const { sonsDuPli } = await import('./declencheurs.js');
    sonsDuPli('read', { index: 7, leader: 0, cards: [], winner: 1, points: 10 }, 0, true);
    expect(moments()).toEqual([]);
  });
});
