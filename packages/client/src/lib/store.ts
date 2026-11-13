/**
 * État client.
 *
 * Le serveur est autoritaire, mais son état avance plus vite que l'oeil : dès
 * que la quatrième carte d'un pli est posée, le pli est déjà vidé côté serveur.
 * On fait donc défiler les `sync` dans une file qui retient chaque étape le
 * temps de son animation. L'affichage a un léger retard sur la vérité, ce qui
 * est exactement ce qu'on veut : rien ne se téléporte.
 */

import { create } from 'zustand';

import {
  beloteShift,
  displayHold,
  BELOTE_PHASES,
  DISPLAY_HOLD,
  TRICK_PHASES,
  SUIT_LABELS,
  SUIT_SYMBOLS,
  type CompletedTrick,
  type DealResult,
  type Suit,
  type GameEvent,
  type GameView,
  type RoomView,
  type Seat,
  type SyncPayload,
} from '@belotom/engine';

import type { DealRecord } from '../store/history.js';
import { sonsDeLEtape, sonsDuPli } from '../audio/declencheurs.js';
import { BELOTE_ANNONCE, type TrickPhase } from '../anim/tokens.js';
import { criesOf, type BeloteBeat, type Sticker } from './cries.js';
import { loadDeckTheme, saveDeckTheme, type DeckTheme } from './identity.js';

export interface Notice {
  id: number;
  message: string;
  tone: 'info' | 'error';
}

export interface ShownScores {
  /** Points de la donne en cours, par équipe. */
  deal: readonly [number, number];
  /** Score de la partie, par équipe. */
  game: readonly [number, number];
}

function scoresOf(game: GameView | null): ShownScores | null {
  if (!game) return null;
  return {
    deal: [game.deal.points[0], game.deal.points[1]],
    game: [game.scores[0], game.scores[1]],
  };
}

export interface Announcement {
  id: number;
  text: string;
  detail?: string;
  seat?: Seat;
  tone: 'gold' | 'neutral';
  /**
   * `spotlight` occupe le centre de l'écran et suspend l'attention ; `toast`
   * glisse en marge ; `bubble` sort de la bouche d'un joueur, à son siège
   * (« Passe », « Je prends »). Une couleur d'atout annoncée mérite le
   * premier, une donne blanche le second, une enchère le troisième.
   */
  kind: 'toast' | 'spotlight' | 'bubble';
  /** Enseigne à afficher en grand, pour une annonce de contrat. */
  suit?: Suit;
  /**
   * Durée de vie, quand elle doit coller à la pause d'affichage du moteur
   * (belote, donne blanche). Sinon, celle de son genre.
   */
  ms?: number;
  /**
   * L'objet du café qui porte l'annonce, quand ce n'est pas une pastille :
   * la donne blanche s'écrit à la craie sur une petite ardoise.
   */
  objet?: 'redonne';
}

interface StoreState {
  connected: boolean;
  room: RoomView | null;
  game: GameView | null;
  playerId: string | null;
  /** Pli complet maintenu au centre le temps qu'on le lise. */
  heldTrick: CompletedTrick | null;
  /**
   * Où en est le pli maintenu : la quatrième carte se pose (`land`), on lit
   * qui l'emporte (`read`), il est regroupé vers le gagnant (`gather`).
   * `null` hors pli complet.
   */
  trickPhase: TrickPhase | null;
  /**
   * Les scores tels qu'on les montre. Ils suivent l'état, sauf quand un pli
   * se termine : le serveur a déjà compté ses points, mais on ne les inscrit
   * qu'au moment où le pli part vers son gagnant — pas pendant que la
   * quatrième carte est encore en l'air.
   */
  scores: ShownScores | null;
  /** Vrai le temps que la donne soit servie : les enchères attendent. */
  dealing: boolean;
  /** Pli affiché dans l'encart « dernier pli », en retard d'un cran sur l'état. */
  displayedLastTrick: CompletedTrick | null;
  /** Incrémenté à chaque nouvelle donne pour rejouer l'animation de distribution. */
  dealKey: number;
  /**
   * Vrai tant que l'affichage n'a pas rattrapé l'état du serveur. On neutralise
   * alors les cartes : proposer un coup qui sera refusé est pire que d'attendre.
   */
  syncing: boolean;
  notices: Notice[];
  announcements: Announcement[];
  /**
   * Les temps de la belote, dans l'ordre : chacun devient une annonce en
   * plein écran. Une seule à la fois, la première de la file ; la suivante
   * attend qu'elle soit finie (la file d'affichage les espace déjà d'autant).
   */
  beloteBeats: BeloteBeat[];
  /** « Coupé ! », « Dix de der », « Capot ! » : les autocollants de table. */
  stickers: Sticker[];
  /**
   * Les donnes déjà jouées, dans l'ordre. Le serveur porte le même historique,
   * mais `GameView` ne le transporte pas : on le reconstitue ici au fil des
   * évènements `deal-end`, là où l'annonce « Capot ! » est déjà détectée.
   */
  dealHistory: DealRecord[];
  deckTheme: DeckTheme;
  setDeckTheme: (theme: DeckTheme) => void;
  setSyncing: (syncing: boolean) => void;
  setConnected: (connected: boolean) => void;
  setPlayerId: (playerId: string | null) => void;
  pushNotice: (message: string, tone?: 'info' | 'error') => void;
  dismissNotice: (id: number) => void;
  dismissAnnouncement: (id: number) => void;
  dismissBeloteBeat: (id: number) => void;
  dismissSticker: (id: number) => void;
  reset: () => void;
  /** Applique une étape déjà sortie de la file. */
  applyStep: (payload: SyncPayload) => void;
  releaseTrick: () => void;
  setTrickPhase: (phase: TrickPhase) => void;
}

/** Au-delà, les messages se recouvrent au lieu de s'informer. */
const MAX_NOTICES = 3;

let sequence = 0;
const nextId = (): number => (sequence += 1);

export const useStore = create<StoreState>((set) => ({
  connected: false,
  room: null,
  game: null,
  playerId: null,
  heldTrick: null,
  trickPhase: null,
  scores: null,
  dealing: false,
  displayedLastTrick: null,
  dealKey: 0,
  dealHistory: [],
  syncing: false,
  notices: [],
  announcements: [],
  beloteBeats: [],
  stickers: [],
  deckTheme: loadDeckTheme(),

  setDeckTheme: (deckTheme) => {
    saveDeckTheme(deckTheme);
    set({ deckTheme });
  },

  setSyncing: (syncing) => set({ syncing }),
  setConnected: (connected) => set({ connected }),
  setPlayerId: (playerId) => set({ playerId }),

  // Un joueur qui s'acharne sur une carte interdite ne doit pas noyer l'écran :
  // on ignore la répétition immédiate et on ne garde que les derniers messages.
  pushNotice: (message, tone = 'info') =>
    set((state) => {
      const last = state.notices[state.notices.length - 1];
      if (last && last.message === message) return state;
      return { notices: [...state.notices, { id: nextId(), message, tone }].slice(-MAX_NOTICES) };
    }),
  dismissNotice: (id) => set((state) => ({ notices: state.notices.filter((n) => n.id !== id) })),
  dismissAnnouncement: (id) =>
    set((state) => ({ announcements: state.announcements.filter((a) => a.id !== id) })),
  dismissBeloteBeat: (id) =>
    set((state) => ({ beloteBeats: state.beloteBeats.filter((beat) => beat.id !== id) })),
  dismissSticker: (id) =>
    set((state) => ({ stickers: state.stickers.filter((sticker) => sticker.id !== id) })),

  reset: () =>
    set({
      room: null,
      game: null,
      playerId: null,
      heldTrick: null,
      trickPhase: null,
      scores: null,
      dealing: false,
      displayedLastTrick: null,
      announcements: [],
      beloteBeats: [],
      stickers: [],
      dealHistory: [],
    }),

  applyStep: (payload) =>
    set((state) => {
      const trickEnd = payload.events.find((event) => event.type === 'trick-end');
      const newDeal = payload.events.some((event) => event.type === 'deal-start');
      const dealHistory = [
        ...state.dealHistory,
        ...payload.events
          .filter((event) => event.type === 'deal-end')
          .map((event, index) =>
            record(event.result, state.dealHistory.length + index + 1, payload.room),
          ),
      ];
      // Les bulles ont leur propre file : un « Passe » ne doit pas pousser
      // dehors la pastille d'un contrat encore à l'écran.
      const described = describe(payload.events, payload.room);
      const announcements = [
        ...state.announcements.filter((a) => a.kind !== 'bubble'),
        ...described.filter((a) => a.kind !== 'bubble'),
      ]
        .slice(-3)
        .concat(
          [...state.announcements, ...described].filter((a) => a.kind === 'bubble').slice(-4),
        );

      // Le pli affiché avant l'envoi dit quelle couleur a été demandée : c'est
      // ce qui fait d'un atout une coupe.
      const cries = criesOf(
        payload.events,
        payload.room,
        payload.game?.deal.trump ?? state.game?.deal.trump ?? null,
        state.heldTrick ? [] : (state.game?.deal.trick ?? []),
      );
      const beloteBeats: BeloteBeat[] = [
        ...(newDeal ? [] : state.beloteBeats),
        ...cries.beats.map((beat) => ({ ...beat, id: nextId() })),
      ];
      // Un autocollant du même envoi (le dix de der, le capot) attend que
      // l'annonce de la belote ait rendu la table.
      const shift = cries.beats.length > 0 ? beloteShift(payload.events) : 0;
      const stickers = [
        ...(newDeal ? [] : state.stickers),
        ...cries.stickers.map((sticker) => ({
          ...sticker,
          id: nextId(),
          ...(shift > 0 ? { delay: shift } : {}),
        })),
      ].slice(-3);

      return {
        room: payload.room,
        game: payload.game,
        announcements,
        beloteBeats,
        stickers,
        dealHistory,
        dealKey: newDeal ? state.dealKey + 1 : state.dealKey,
        heldTrick: trickEnd ? trickEnd.trick : newDeal ? null : state.heldTrick,
        trickPhase: trickEnd ? 'land' : newDeal ? null : state.trickPhase,
        scores: trickEnd ? (state.scores ?? scoresOf(state.game)) : scoresOf(payload.game ?? null),
        dealing: newDeal ? true : state.dealing,
        // Tant qu'un pli est maintenu au centre, l'encart garde le précédent :
        // les cartes voyagent visuellement de l'un vers l'autre.
        displayedLastTrick: newDeal
          ? null
          : trickEnd
            ? state.displayedLastTrick
            : (payload.game?.deal.lastTrick ?? state.displayedLastTrick),
      };
    }),

  setTrickPhase: (trickPhase) =>
    set((state) =>
      !state.heldTrick
        ? state
        : // Les points s'inscrivent quand le pli part vers son gagnant.
          trickPhase === 'gather'
          ? { trickPhase, scores: scoresOf(state.game) }
          : { trickPhase },
    ),

  releaseTrick: () =>
    set((state) => ({
      heldTrick: null,
      trickPhase: null,
      dealing: false,
      scores: scoresOf(state.game),
      displayedLastTrick: state.heldTrick ?? state.game?.deal.lastTrick ?? state.displayedLastTrick,
    })),
}));

/**
 * Les temps d'un pli complet à l'écran, comptés depuis l'arrivée de l'envoi.
 *
 * Ils découpent `TRICK_PHASES`, la source partagée avec le serveur : la
 * quatrième carte se pose (`land`), le pli se lit (`read`), il se regroupe
 * vers le gagnant (`gather`), puis il quitte le tapis et vole vers l'encart du
 * dernier pli (`collect`) — ce vol se joue après `release`, dans la couche de
 * vol, et l'envoi suivant attend qu'il soit fini. Au huitième pli, la lecture
 * s'allonge du temps du badge « +10 de der ».
 */
export function trickBeats(
  trick: CompletedTrick,
  shift = 0,
): { read: number; gather: number; release: number } {
  // Une belote posée sur la 4ᵉ carte passe d'abord, en plein écran : le pli
  // attend dessous, posé, qu'elle ait fini (`beloteShift`).
  const read = TRICK_PHASES.land + shift;
  const bonus = trick.index === 7 ? DISPLAY_HOLD.lastTrickBonus : 0;
  const gather = read + TRICK_PHASES.read + bonus;
  return { read, gather, release: gather + TRICK_PHASES.gather };
}

function nameOf(room: RoomView, seat: Seat): string {
  return room.players.find((player) => player.seat === seat)?.name ?? `Siège ${seat + 1}`;
}

/** Traduit les événements du moteur en annonces lisibles. */
/**
 * Une donne finie, telle qu'on la relit sur la feuille de score : le numéro,
 * qui a pris, l'atout, et ce que chaque équipe a marqué. Le preneur est nommé
 * plutôt que numéroté — un siège ne dit rien une fois la partie finie.
 *
 * Le numéro vient du rang dans l'historique, pas de `game.dealNumber` : à la
 * fin d'une donne, le serveur a déjà ouvert la suivante dans le même envoi, et
 * chaque ligne aurait porté le numéro de la donne d'après.
 */
function record(result: DealResult, dealNumber: number, room: RoomView): DealRecord {
  const taker =
    result.taker === null
      ? null
      : (room.players.find((player) => player.seat === result.taker)?.name ?? null);
  return {
    dealNumber,
    taker,
    trump: result.trump,
    result: result.kind,
    scored: [result.scored[0], result.scored[1]],
  };
}

export function describe(events: readonly GameEvent[], room: RoomView): Announcement[] {
  const out: Announcement[] = [];
  for (const event of events) {
    switch (event.type) {
      // Le donneur porte un jeton à sa place tout au long de la donne, mais on
      // le dit aussi au moment où les cartes partent : c'est là qu'on regarde
      // le tapis, et c'est ce qui explique le sens du service.
      case 'deal-start':
        out.push({
          id: nextId(),
          text: 'Je donne',
          detail: `${nameOf(room, event.dealer)} distribue`,
          seat: event.dealer,
          tone: 'neutral',
          kind: 'bubble',
        });
        break;
      // Chaque enchère se dit à voix haute, à sa place : qui a passé est une
      // information de jeu (le partenaire a passé : il est faible), et sans
      // elle on ne voyait qu'un jeton de tour qui se déplace, sans savoir si
      // le voisin avait parlé ou si le réseau avait décroché. Le valet forcé
      // n'est pas une parole : la pastille du contrat le dit.
      case 'bid':
        if (event.forced) break;
        out.push({
          id: nextId(),
          text: event.taken ? 'Je prends' : 'Passe',
          detail: `${nameOf(room, event.seat)} ${event.taken ? 'prend' : 'passe'}`,
          seat: event.seat,
          ...(event.taken && event.suit ? { suit: event.suit } : {}),
          tone: event.taken ? 'gold' : 'neutral',
          kind: 'bubble',
        });
        break;
      case 'contract':
        out.push({
          id: nextId(),
          // Avec le valet forcé, personne n'a choisi : il faut le dire, sinon
          // le joueur croit à un bug.
          text: event.forced
            ? `Valet forcé — ${nameOf(room, event.taker)} prend`
            : `${nameOf(room, event.taker)} prend`,
          detail: `atout ${SUIT_LABELS[event.trump]}`,
          seat: event.taker,
          suit: event.trump,
          tone: 'gold',
          kind: 'spotlight',
        });
        break;
      case 'bidding-round-2':
        out.push({
          id: nextId(),
          text: 'Second tour',
          detail: 'chacun peut choisir une autre couleur',
          tone: 'neutral',
          kind: 'toast',
        });
        break;
      // Belote, rebelote et capot ne passent plus par la pastille centrale :
      // la belote a son annonce en plein écran, le capot son tampon sur le
      // tapis (`criesOf`, `TableCries`).
      // Les dire deux fois, c'était les dire moins bien.
      // Un message court, le temps exact où le serveur retient la table avant
      // de redonner seul : pas de récapitulatif, il n'y a rien à compter.
      case 'no-bid':
        out.push({
          id: nextId(),
          text: 'Personne n’a pris — on redonne',
          tone: 'neutral',
          kind: 'toast',
          objet: 'redonne',
          ms: DISPLAY_HOLD.noBid,
        });
        break;
      default:
        break;
    }
  }
  return out;
}

/**
 * File d'affichage : chaque `sync` attend la fin de l'animation du précédent.
 * Le serveur peut envoyer trois états en 50 ms, ils seront joués l'un après
 * l'autre.
 */
/** La donne s'est-elle finie en capot ? (le dernier pli ne fait alors pas sonner le dix de der) */
function estCapot(game: GameView | null): boolean {
  const kind = game?.deal.result?.kind;
  return kind === 'capot-takers' || kind === 'capot-defense';
}

export function createSyncQueue() {
  const pending: SyncPayload[] = [];
  let timer: ReturnType<typeof setTimeout> | null = null;
  /** Les temps intermédiaires d'un pli complet : lecture, regroupement, départ du tapis. */
  let beats: ReturnType<typeof setTimeout>[] = [];
  let busy = false;
  /** Les verres de belote, calés sur l'impact du tampon. */
  let stamps: ReturnType<typeof setTimeout>[] = [];

  const clearBeats = (): void => {
    for (const beat of beats) clearTimeout(beat);
    beats = [];
  };

  const step = (): void => {
    const payload = pending.shift();
    if (!payload) {
      busy = false;
      useStore.getState().setSyncing(false);
      return;
    }
    busy = true;
    useStore.getState().applyStep(payload);
    // Le verre de la belote sonne au coup de tampon, pas à l'arrivée de
    // l'envoi : la carte se pose, l'annonce couvre la table, le mot s'abat —
    // et le son avec lui. Un seul son, une seule fois.
    sonsDeLEtape(
      payload.events.filter((event) => event.type !== 'belote'),
      payload.game?.seat,
    );
    for (const event of payload.events) {
      if (event.type !== 'belote') continue;
      stamps.push(
        setTimeout(
          () => sonsDeLEtape([event], payload.game?.seat),
          BELOTE_PHASES.lead + BELOTE_ANNONCE.impact[event.step],
        ),
      );
    }
    // La même pause que celle que le serveur compte avant de faire jouer un
    // robot (`room.displayUntil`) : une seule horloge pour les deux.
    const hold = displayHold(payload.events);
    useStore.getState().setSyncing(hold > 0 || pending.length > 0);
    clearBeats();
    const trickEnd = payload.events.find((event) => event.type === 'trick-end');
    if (trickEnd) {
      // Le coup qui ferme le pli et la fin du pli arrivent ensemble : on les
      // rejoue l'un après l'autre. La carte se pose, le pli se lit, il est
      // regroupé, puis il quitte le tapis ; l'envoi suivant attend que le
      // ramassage soit fini, à `hold`.
      const at = trickBeats(trickEnd.trick, beloteShift(payload.events));
      beats = [
        setTimeout(() => {
          useStore.getState().setTrickPhase('read');
          const { heldTrick, game } = useStore.getState();
          sonsDuPli('read', heldTrick, game?.seat, estCapot(game));
        }, at.read),
        setTimeout(() => {
          useStore.getState().setTrickPhase('gather');
          const { heldTrick, game } = useStore.getState();
          sonsDuPli('gather', heldTrick, game?.seat, estCapot(game));
        }, at.gather),
        setTimeout(() => useStore.getState().releaseTrick(), Math.min(at.release, hold)),
      ];
    }
    timer = setTimeout(() => {
      useStore.getState().releaseTrick();
      step();
    }, hold);
  };

  return {
    push(payload: SyncPayload): void {
      pending.push(payload);
      if (busy) useStore.getState().setSyncing(true);
      else step();
    },
    clear(): void {
      pending.length = 0;
      busy = false;
      clearBeats();
      for (const stamp of stamps) clearTimeout(stamp);
      stamps = [];
      if (timer) clearTimeout(timer);
      timer = null;
      useStore.getState().setSyncing(false);
    },
  };
}
