/**
 * Vue d'un joueur sur la partie.
 *
 * Le serveur ne diffuse jamais `GameState` tel quel : il contient les mains de
 * tout le monde et le talon. `viewFor` en extrait ce qu'un siège donné a le
 * droit de voir. C'est la seule barrière anti-triche du jeu, elle est donc
 * volontairement explicite plutôt que « par omission ».
 */

import type { Card, Suit } from './cards.js';
import { playableCards } from './game.js';
import type { PlayedCard, Seat, TeamId } from './rules.js';
import type {
  BiddingRound,
  ByTeam,
  BySeat,
  CompletedTrick,
  DealPhase,
  DealResult,
  GameOptions,
  GameState,
} from './types.js';

export interface DealView {
  dealer: Seat;
  phase: DealPhase;
  round: BiddingRound;
  turn: Seat;
  /**
   * Nombre de « passe » déjà prononcés dans le tour d'enchères en cours.
   * Chacun les a entendus : combiné au donneur, cela dit exactement qui a parlé.
   */
  passes: number;
  /** Retourne visible tant qu'elle n'a pas été ramassée par le preneur. */
  turnedCard: Card | null;
  /**
   * La retourne, pour toute la donne, et qui l'a ramassée.
   *
   * C'est une information publique : tout le monde l'a vue face visible, puis
   * l'a vue partir chez le preneur. Un joueur attentif s'en souvient ; un
   * joueur qui revient après une coupure doit pouvoir la retrouver, et le
   * robot en tient compte (la carte est chez le preneur tant qu'elle n'est pas
   * tombée). `holder` vaut `null` pendant les enchères et après une donne
   * blanche.
   *
   * Optionnel dans le type pour rester compatible avec un client ou un serveur
   * plus ancien ; le serveur actuel le renseigne toujours.
   */
  turnUp?: { card: Card; holder: Seat | null };
  trump: Suit | null;
  taker: Seat | null;
  forcedTake: boolean;
  trickLeader: Seat;
  trick: PlayedCard[];
  trickNumber: number;
  /**
   * Plis déjà ramassés dans la donne, dans l'ordre.
   *
   * C'est de l'information strictement publique : ces cartes ont été posées
   * face visible devant tout le monde. La diffuser permet au client d'y revenir
   * et au robot de compter les cartes comme le ferait un joueur attentif —
   * lui refuser cette mémoire ne le rendrait pas plus loyal, juste amnésique.
   */
  tricks: CompletedTrick[];
  lastTrick: CompletedTrick | null;
  /** Siège de la belote, révélé seulement après la première annonce. */
  beloteSeat: Seat | null;
  beloteProgress: 0 | 1 | 2;
  /** Points de cartes engrangés dans la donne en cours. */
  points: ByTeam<number>;
  handCounts: BySeat<number>;
  result: DealResult | null;
}

export interface GameView {
  options: GameOptions;
  status: 'playing' | 'finished';
  scores: ByTeam<number>;
  litigePot: number;
  dealNumber: number;
  winner: TeamId | null;
  history: DealResult[];
  deal: DealView;
  /** Siège du destinataire, et sa main. */
  seat: Seat;
  hand: Card[];
  /** Cartes jouables ici et maintenant ; vide si ce n'est pas son tour. */
  playable: Card[];
  /**
   * Le destinataire regarde sans jouer.
   *
   * Sa main est vide et le restera : un spectateur qui verrait des cartes
   * pourrait les signaler à un joueur, et la belote se joue à quatre autour
   * d'une table où personne ne regarde par-dessus l'épaule. Il voit tout le
   * reste — le tapis, les plis, les scores, les annonces — parce que tout cela
   * a été posé face visible.
   */
  spectating: boolean;
}

export function viewFor(state: GameState, seat: Seat): GameView {
  const { deal } = state;
  return {
    options: state.options,
    status: state.status,
    scores: state.scores,
    litigePot: state.litigePot,
    dealNumber: state.dealNumber,
    winner: state.winner,
    history: state.history,
    seat,
    hand: [...deal.hands[seat]],
    playable: playableCards(deal, seat),
    spectating: false,
    deal: {
      dealer: deal.dealer,
      phase: deal.phase,
      round: deal.round,
      turn: deal.turn,
      passes: deal.passes,
      turnedCard: deal.turnedTaken ? null : deal.turnedCard,
      turnUp: { card: deal.turnedCard, holder: deal.turnedTaken ? deal.taker : null },
      trump: deal.trump,
      taker: deal.taker,
      forcedTake: deal.forcedTake,
      trickLeader: deal.trickLeader,
      trick: deal.trick,
      trickNumber: deal.tricks.length + 1,
      tricks: deal.tricks,
      lastTrick: deal.lastTrick,
      beloteSeat: deal.beloteProgress > 0 ? deal.beloteSeat : null,
      beloteProgress: deal.beloteProgress,
      points: deal.points,
      handCounts: [
        deal.hands[0].length,
        deal.hands[1].length,
        deal.hands[2].length,
        deal.hands[3].length,
      ],
      result: deal.result,
    },
  };
}

/**
 * Vue d'un spectateur.
 *
 * Construite à partir de la vue d'un siège, dont on retire tout ce qui n'était
 * pas sur la table : la main et les cartes jouables. Le siège annoncé est celui
 * du donneur, faute de mieux — un spectateur n'en a pas, et le client se sert de
 * ce champ pour orienter le tapis. Il verra donc la table dans l'axe du donneur,
 * ce qui est exactement la place d'un observateur debout derrière lui.
 *
 * Partir de `viewFor` plutôt que de recopier la projection est délibéré : le
 * jour où un champ s'ajoute à la vue, il suivra ici sans qu'on y pense, et la
 * seule chose à décider restera « faut-il le cacher ? ».
 */
export function spectatorView(state: GameState): GameView {
  const seat = state.deal.dealer;
  return {
    ...viewFor(state, seat),
    hand: [],
    playable: [],
    spectating: true,
  };
}
