/**
 * Tempo de la table, partagé par le serveur et le client.
 *
 * Le client retient chaque envoi du serveur le temps de le montrer : la carte
 * atterrit, le pli reste posé, puis il est ramassé. Le serveur, lui, décide
 * quand un robot joue. Tant que ces deux horloges vivaient chacune de leur
 * côté, le robot « réfléchissait » pendant que le client montrait encore le
 * pli précédent, et son entame tombait au moment même du ramassage — trois
 * fois sur dix après un pli.
 *
 * Ce fichier est la seule source de ces durées. Le serveur attend
 * `displayHold(événements)` **puis** le temps de réflexion du robot ; le client
 * retient l'affichage pendant ces mêmes durées.
 *
 * Toutes les valeurs sont en millisecondes.
 */

import type { GameEvent } from './types.js';
import type { Rng } from './types.js';

/** Les quatre temps d'un pli complet, du point de vue de celui qui regarde. */
export const TRICK_PHASES = {
  /** La quatrième carte vole vers le tapis et s'y pose. */
  land: 300,
  /** Le pli reste immobile, la carte maîtresse en lumière : on le lit. */
  read: 650,
  /** Les cartes glissent vers le gagnant, le badge « +points » rebondit. */
  gather: 450,
  /** Le pli est ramassé et quitte le tapis. */
  collect: 300,
} as const;

/** Durée totale d'un pli complet à l'écran, de la 4ᵉ carte au tapis vide. */
export const TRICK_HOLD_MS =
  TRICK_PHASES.land + TRICK_PHASES.read + TRICK_PHASES.gather + TRICK_PHASES.collect;

/**
 * L'annonce de la belote, en plein écran (le « coup de tampon » de la
 * maquette) : la carte annoncée se pose, puis l'annonce couvre la table.
 *
 * Personne ne la passe : c'est la partie qui l'attend. Le serveur ne fait pas
 * jouer de robot avant sa fin, et la file d'affichage du client retient la
 * suite d'autant.
 */
export const BELOTE_PHASES = {
  /** Le roi ou la dame se pose sur le tapis avant que l'annonce ne parte. */
  lead: TRICK_PHASES.land,
  /** « Belote ! » : le roi claque, le mot est tamponné, la gerbe part. */
  belote: 1750,
  /** « Rebelote ! » : la dame répond, le mot bat trois fois, « +20 points ». */
  rebelote: 2500,
} as const;

/**
 * Pauses d'affichage, par événement.
 *
 * Quand un envoi en contient plusieurs, c'est la plus longue qui compte : elles
 * se jouent en même temps à l'écran. Une exception : la belote posée sur la
 * 4ᵉ carte d'un pli. L'annonce couvre la table ; le pli attend donc qu'elle
 * soit finie pour se lire et se ramasser (voir `beloteShift`).
 */
export const DISPLAY_HOLD = {
  /** Les vingt cartes servies (~1 000 ms) et la retourne dévoilée (320 ms). */
  dealStart: 1800,
  /** « Second tour » : on laisse le temps de le lire avant qu'on reparle. */
  biddingRound2: 900,
  /** Qui a pris, et à quelle couleur ; la retourne vole vers le preneur. */
  contract: 1600,
  /** Le complément de distribution, masqué par la pause du contrat. */
  handsCompleted: 600,
  /** Pli complet : atterrissage, lecture, regroupement, ramassage. */
  trick: TRICK_HOLD_MS,
  /** Badge « +10 de der » sur le huitième pli, en plus du pli lui-même. */
  lastTrickBonus: 600,
  /** « Belote ! » en plein écran, après que le roi s'est posé. */
  belote: BELOTE_PHASES.lead + BELOTE_PHASES.belote,
  /** « Rebelote ! » : plus ample, il répond à la belote et apporte les 20 points. */
  rebelote: BELOTE_PHASES.lead + BELOTE_PHASES.rebelote,
  /** Donne blanche : « Personne n'a pris — on redonne », puis on redonne. */
  noBid: 1800,
} as const;

/**
 * Bulle « Passe » / « Je prends » au-dessus du siège qui parle.
 *
 * Elle ne retient pas l'affichage : le voisin peut commencer à réfléchir
 * pendant qu'elle s'efface, comme autour d'une vraie table.
 */
export const BID_BUBBLE_MS = 900;

/**
 * Récapitulatif de fin de donne, compté **après** la pause d'affichage du
 * dernier pli : le compte à rebours est vu en entier.
 */
export const DEAL_SUMMARY_MS = 8000;

/**
 * Le temps dont l'annonce de la belote d'un envoi décale le pli qui se ferme
 * avec elle : la 4ᵉ carte se pose, l'annonce passe, puis le pli se lit et se
 * ramasse. Zéro sans belote.
 */
export function beloteShift(events: readonly GameEvent[]): number {
  const belote = events.find((event) => event.type === 'belote');
  if (!belote) return 0;
  return belote.step === 'belote' ? BELOTE_PHASES.belote : BELOTE_PHASES.rebelote;
}

/** Pause d'affichage d'un envoi du serveur. */
export function displayHold(events: readonly GameEvent[]): number {
  let hold = 0;
  const shift = beloteShift(events);
  const keep = (value: number): void => {
    hold = Math.max(hold, value);
  };
  for (const event of events) {
    switch (event.type) {
      case 'deal-start':
        keep(DISPLAY_HOLD.dealStart);
        break;
      case 'bidding-round-2':
        keep(DISPLAY_HOLD.biddingRound2);
        break;
      case 'contract':
        keep(DISPLAY_HOLD.contract);
        break;
      case 'hands-completed':
        keep(DISPLAY_HOLD.handsCompleted);
        break;
      case 'trick-end':
        keep(
          shift +
            (event.trick.index === 7 ? DISPLAY_HOLD.trick + DISPLAY_HOLD.lastTrickBonus : DISPLAY_HOLD.trick),
        );
        break;
      case 'belote':
        keep(event.step === 'belote' ? DISPLAY_HOLD.belote : DISPLAY_HOLD.rebelote);
        break;
      case 'no-bid':
        keep(DISPLAY_HOLD.noBid);
        break;
      default:
        break;
    }
  }
  return hold;
}

// ── Réflexion des robots ────────────────────────────────────────────────────

/** Temps de réflexion simulé, selon la nature de la décision : [min, max[. */
export const THINKING = {
  /** Passer se décide vite : la main ne vaut rien, ça se voit. */
  pass: [700, 1300],
  /** Prendre engage toute la donne : on hésite un peu. */
  take: [1400, 2400],
  /** Poser une carte, quand il y a un choix à faire. */
  play: [800, 1600],
  /** Coup forcé : il n'y a rien à décider, inutile de faire semblant. */
  forced: [450, 800],
  /**
   * Enchère dont on ignore encore l'issue (robots externes, qui tirent le
   * délai avant de décider). Couvre les deux cas ci-dessus.
   */
  bid: [700, 2400],
} as const;

export type ThinkingKind = keyof typeof THINKING;

/**
 * Temps de réflexion simulé, pour que la table respire.
 *
 * Un robot qui répond au quart de seconde ne se suit plus : les cartes tombent
 * avant qu'on ait lu la précédente. Ce délai s'ajoute à `displayHold` : le
 * robot commence à réfléchir quand le tapis est lisible, pas avant.
 */
export function thinkingDelay(rng: Rng, kind: ThinkingKind = 'play'): number {
  const [floor, ceiling] = THINKING[kind];
  return floor + Math.floor(rng() * (ceiling - floor));
}
