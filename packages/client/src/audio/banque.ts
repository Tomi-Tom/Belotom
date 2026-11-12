/**
 * La banque de sons : charger les fichiers, les décoder, les jouer.
 *
 * Tout passe par le contexte et le bus du cadre commun (`@tombp/arcade`) : le
 * bouton de son et le volume partagé de la collection s'appliquent donc sans
 * rien faire ici. La banque est écrite comme une fabrique dont on injecte les
 * dépendances (contexte, chargement, horloge, hasard) : c'est ce qui permet de
 * la tester avec un faux contexte, sans navigateur ni oreille.
 *
 * Les règles, dans l'ordre où elles s'appliquent :
 *
 * 1. **Rien avant le premier geste.** `precharger()` est appelé au premier
 *    appui ; l'accueil ne coûte aucun octet audio. Les sons de cartes passent
 *    d'abord (ils servent dans la seconde), le reste suit en tâche de fond.
 * 2. **Opus d'abord, AAC sinon.** Si un `.ogg` ne se décode pas (Safari avant
 *    18.4), la banque bascule une fois pour toutes sur les `.m4a`.
 * 3. **Pas prêt, pas de son.** Un son en retard sur son geste est pire qu'un
 *    silence : un fichier pas encore décodé ne joue pas.
 * 4. **Jamais deux fois de suite la même prise**, hauteur ±3 %, volume −2…0 dB :
 *    trente-deux cartes posées par donne ne doivent pas sonner comme une
 *    mitraillette.
 * 5. **Anti-rafale** : un même moment ne rejoue pas à moins de 40 ms.
 */

import { CATALOGUE, PRIORITAIRES, type Moment } from './catalogue.js';

export type Format = 'ogg' | 'm4a';

export interface Dependances {
  /** Le contexte audio s'il est ouvert, sans l'ouvrir. */
  contexte: () => AudioContext | null;
  /** Le nœud où brancher les sons (le bus de volume de l'arcade). */
  sortie: () => AudioNode | null;
  /** Récupère les octets d'un fichier. */
  charger: (url: string) => Promise<ArrayBuffer>;
  /** Le dossier des sons, avec sa barre finale. */
  base: string;
  /** Horloge en millisecondes. */
  maintenant: () => number;
  /** Un nombre dans [0, 1). */
  aleatoire: () => number;
  /** Repousse un travail de fond à un moment calme. */
  differer: (travail: () => void) => void;
  /** Prévenu à chaque son joué (journal de vérification). */
  journal?: (entree: EntreeJournal) => void;
}

export interface EntreeJournal {
  moment: Moment;
  fichier: string;
  /** Instant de la demande, en millisecondes (horloge `maintenant`). */
  t: number;
  pan: number;
  retard: number;
}

export interface OptionsJeu {
  /** Panoramique, de −1 (gauche) à 1 (droite). */
  pan?: number;
  /** Décalage de hauteur fixe, en cents ; remplace la variation aléatoire. */
  cents?: number;
  /** Attente avant de jouer, en secondes. */
  retard?: number;
  /** Gain ajouté, en dB. */
  gainDb?: number;
}

/** Un même moment ne rejoue pas plus vite que ça. */
export const ANTI_RAFALE_MS = 40;

/** Seuil du silence de tête qu'on saute (≈ −50 dBFS) et durée maximale examinée. */
const SEUIL_SILENCE = 0.003;
const TETE_MAX_S = 0.12;

interface Tampon {
  buffer: AudioBuffer;
  /** Silence de tête à sauter (délai d'amorce de l'AAC notamment), en secondes. */
  debut: number;
}

const dbVersGain = (db: number): number => 10 ** (db / 20);

/** Le premier échantillon audible, pour démarrer pile sur l'attaque. */
export function silenceDeTete(buffer: AudioBuffer): number {
  const donnees = buffer.getChannelData(0);
  const fin = Math.min(donnees.length, Math.round(buffer.sampleRate * TETE_MAX_S));
  for (let i = 0; i < fin; i += 1) {
    if (Math.abs(donnees[i]!) > SEUIL_SILENCE) return Math.max(0, i / buffer.sampleRate - 0.002);
  }
  return 0;
}

function decoder(ctx: AudioContext, octets: ArrayBuffer): Promise<AudioBuffer> {
  // Les vieux Safari ne connaissent que la forme à rappels.
  return new Promise((resoudre, rejeter) => {
    const promesse = ctx.decodeAudioData(octets, resoudre, rejeter) as Promise<AudioBuffer> | undefined;
    promesse?.then?.(resoudre, rejeter);
  });
}

export function creerBanque(dep: Dependances) {
  const tampons = new Map<string, Tampon>();
  const enCours = new Map<string, Promise<void>>();
  const derniereprise = new Map<Moment, string>();
  const dernierJeu = new Map<Moment, number>();
  let format: Format = 'ogg';
  let lance = false;

  let boucle: { source: AudioBufferSourceNode; gain: GainNode } | null = null;
  let ambianceVoulue = false;

  async function chargerFichier(ctx: AudioContext, nom: string): Promise<void> {
    if (tampons.has(nom)) return;
    const essayer = async (f: Format): Promise<AudioBuffer> =>
      decoder(ctx, await dep.charger(`${dep.base}${nom}.${f}`));
    let buffer: AudioBuffer;
    if (format === 'ogg') {
      try {
        buffer = await essayer('ogg');
      } catch {
        // Pas d'Opus ici : tous les fichiers suivants partiront en AAC.
        format = 'm4a';
        buffer = await essayer('m4a');
      }
    } else {
      buffer = await essayer('m4a');
    }
    tampons.set(nom, { buffer, debut: silenceDeTete(buffer) });
  }

  function chargerMoment(moment: Moment): Promise<void> {
    const ctx = dep.contexte();
    if (!ctx) return Promise.resolve();
    return Promise.all(
      CATALOGUE[moment].fichiers.map(([nom]) => {
        let promesse = enCours.get(nom);
        if (!promesse) {
          // Un fichier introuvable reste muet ; il ne bloque pas les autres.
          promesse = chargerFichier(ctx, nom).catch(() => undefined);
          enCours.set(nom, promesse);
        }
        return promesse;
      }),
    ).then(() => undefined);
  }

  /**
   * Charge tout, dans l'ordre utile. À appeler au premier geste, une fois le
   * contexte ouvert ; les appels suivants ne refont rien.
   */
  async function precharger(): Promise<void> {
    if (lance || !dep.contexte()) return;
    lance = true;
    await Promise.all(PRIORITAIRES.map(chargerMoment));
    const reste = (Object.keys(CATALOGUE) as Moment[]).filter(
      (moment) => !PRIORITAIRES.includes(moment) && moment !== 'ambiance',
    );
    await new Promise<void>((fini) =>
      dep.differer(() => {
        void Promise.all(reste.map(chargerMoment)).then(() => fini());
      }),
    );
    // L'ambiance ferme la marche : 70 Ko qui ne servent qu'à l'arrière-plan.
    await chargerMoment('ambiance');
    if (ambianceVoulue) demarrerAmbiance();
  }

  function pret(moment: Moment): string[] {
    return CATALOGUE[moment].fichiers.map(([nom]) => nom).filter((nom) => tampons.has(nom));
  }

  /** Tire une prise prête, jamais la même que la précédente quand on a le choix. */
  function choisir(moment: Moment): string | null {
    const prets = pret(moment);
    if (prets.length === 0) return null;
    const precedente = derniereprise.get(moment);
    const candidats = prets.length > 1 ? prets.filter((nom) => nom !== precedente) : prets;
    const nom = candidats[Math.min(candidats.length - 1, Math.floor(dep.aleatoire() * candidats.length))]!;
    derniereprise.set(moment, nom);
    return nom;
  }

  function brancher(ctx: AudioContext, sortie: AudioNode, source: AudioNode, gain: GainNode, pan: number): void {
    source.connect(gain);
    if (pan !== 0 && typeof ctx.createStereoPanner === 'function') {
      const panoramique = ctx.createStereoPanner();
      panoramique.pan.value = Math.max(-1, Math.min(1, pan));
      gain.connect(panoramique);
      panoramique.connect(sortie);
    } else {
      gain.connect(sortie);
    }
  }

  /** Joue un moment. Renvoie le nom de la prise jouée, ou `null` (silence). */
  function jouer(moment: Moment, options: OptionsJeu = {}): string | null {
    const ctx = dep.contexte();
    const sortie = dep.sortie();
    if (!ctx || !sortie || ctx.state !== 'running') return null;
    const t = dep.maintenant();
    const avant = dernierJeu.get(moment);
    if (avant !== undefined && t - avant < ANTI_RAFALE_MS) return null;
    const nom = choisir(moment);
    if (!nom) return null;
    dernierJeu.set(moment, t);

    const fiche = CATALOGUE[moment];
    const { buffer, debut } = tampons.get(nom)!;
    const gainFichier = fiche.fichiers.find(([n]) => n === nom)![1];
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    if (options.cents !== undefined) {
      source.playbackRate.value = 2 ** (options.cents / 1200);
    } else if (fiche.hauteurPct > 0) {
      source.playbackRate.value = 1 + ((dep.aleatoire() * 2 - 1) * fiche.hauteurPct) / 100;
    }
    const gain = ctx.createGain();
    gain.gain.value = dbVersGain(gainFichier - 2 * dep.aleatoire() + (options.gainDb ?? 0));
    const pan = options.pan ?? 0;
    brancher(ctx, sortie, source, gain, pan);
    const retard = Math.max(0, options.retard ?? 0);
    source.start(ctx.currentTime + retard, debut);
    dep.journal?.({ moment, fichier: nom, t, pan, retard });
    return nom;
  }

  function demarrerAmbiance(): void {
    if (boucle) return;
    const ctx = dep.contexte();
    const sortie = dep.sortie();
    const tampon = tampons.get('ambiance');
    if (!ctx || !sortie || !tampon) return;
    const source = ctx.createBufferSource();
    source.buffer = tampon.buffer;
    source.loop = true;
    const gain = ctx.createGain();
    // Entrée en fondu : l'ambiance arrive, elle ne s'allume pas.
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(dbVersGain(CATALOGUE.ambiance.fichiers[0]![1]), ctx.currentTime, 0.6);
    brancher(ctx, sortie, source, gain, 0);
    source.start(ctx.currentTime);
    boucle = { source, gain };
    dep.journal?.({ moment: 'ambiance', fichier: 'ambiance', t: dep.maintenant(), pan: 0, retard: 0 });
  }

  function arreterAmbiance(): void {
    const ctx = dep.contexte();
    if (!boucle || !ctx) {
      boucle = null;
      return;
    }
    const { source, gain } = boucle;
    gain.gain.setTargetAtTime(0, ctx.currentTime, 0.25);
    source.stop(ctx.currentTime + 1.5);
    boucle = null;
  }

  /** Veut-on l'ambiance ? Elle démarre dès que son fichier est prêt. */
  function ambiance(active: boolean): void {
    ambianceVoulue = active;
    if (active) demarrerAmbiance();
    else arreterAmbiance();
  }

  /** La salle se tait un instant (capot) : l'ambiance baisse puis revient. */
  function assourdirAmbiance(db: number, dureeS: number): void {
    const ctx = dep.contexte();
    if (!boucle || !ctx) return;
    const normal = dbVersGain(CATALOGUE.ambiance.fichiers[0]![1]);
    const { gain } = boucle;
    gain.gain.setTargetAtTime(normal * dbVersGain(db), ctx.currentTime, 0.08);
    gain.gain.setTargetAtTime(normal, ctx.currentTime + dureeS, 0.5);
  }

  return {
    precharger,
    chargerMoment,
    jouer,
    ambiance,
    assourdirAmbiance,
    /** Pour les tests et le journal. */
    etat: () => ({ format, prets: [...tampons.keys()], ambiance: boucle !== null }),
  };
}

export type Banque = ReturnType<typeof creerBanque>;
