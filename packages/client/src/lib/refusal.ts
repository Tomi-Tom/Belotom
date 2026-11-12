/**
 * Explication d'un coup refusé.
 *
 * Griser une carte dit qu'elle est interdite, pas pourquoi. En belote, les
 * obligations sont la première source d'erreur des joueurs occasionnels : le
 * refus est l'occasion d'enseigner la règle plutôt que de simplement bloquer.
 */

import {
  SUIT_LABELS,
  masterIndex,
  partnerOf,
  strengthOf,
  suitOf,
  type Card,
  type PlayedCard,
  type Seat,
  type Suit,
} from '@belotom/engine';

export function refusalReason(
  trick: readonly PlayedCard[],
  hand: readonly Card[],
  trump: Suit,
  seat: Seat,
  card: Card,
): string {
  if (trick.length === 0) return 'Cette carte n’est pas jouable ici.';

  const led = suitOf(trick[0]!.card);
  const hasLed = hand.some((held) => suitOf(held) === led);

  if (hasLed && suitOf(card) !== led) {
    return led === trump
      ? 'Il faut fournir de l’atout.'
      : `Il faut fournir à ${SUIT_LABELS[led].toLowerCase()}.`;
  }

  if (led === trump && hasLed) {
    return 'À l’atout, il faut monter au-dessus du plus fort atout déjà posé, même quand c’est votre partenaire qui le tient.';
  }

  const trumps = hand.filter((held) => suitOf(held) === trump);
  if (!hasLed && trumps.length > 0) {
    const master = trick[masterIndex(trick, trump)]!;
    if (master.seat === partnerOf(seat)) return 'Cette carte n’est pas jouable ici.';
    const cut = trick.some((played) => suitOf(played.card) === trump);
    const highest = Math.max(
      0,
      ...trick.filter((played) => suitOf(played.card) === trump).map((played) => strengthOf(played.card, trump)),
    );
    const canOvertrump = trumps.some((held) => strengthOf(held, trump) > highest);
    if (cut && canOvertrump) {
      return 'Un adversaire a coupé : il faut surcouper si vous le pouvez.';
    }
    if (cut) {
      // Le cas qui surprend le plus : on ne peut pas prendre le pli, et il
      // faut pourtant sacrifier un atout.
      return 'Un adversaire a coupé et vous ne pouvez pas monter : il faut quand même jouer atout (pisser).';
    }
    return 'Vous n’avez pas la couleur demandée et votre partenaire n’est pas maître : il faut couper.';
  }

  return 'Cette carte n’est pas jouable ici.';
}
