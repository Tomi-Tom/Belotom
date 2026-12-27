import { useEffect, useRef } from 'react';

import { type Card as CardId, type DealView, type Seat } from '@belotom/engine';

import { anchorBySelector, takeOrigin, useFlights, type Anchor } from '../anim/flight.js';
import { DEAL, SPRING } from '../anim/tokens.js';

/*
 * Le complément, après la prise. Les mains adverses ne montrent que cinq dos :
 * leurs trois cartes de plus partent du paquet et s'y fondent. La retourne,
 * elle, quitte le panneau d'enchères pour le jeu du preneur — de face, et se
 * retourne en arrivant chez un adversaire. (Chez soi, c'est la main qui la
 * fait venir : voir `Hand`.)
 */
export function Complement({
  deal,
  mySeat,
  dealKey,
  backWidth,
  dealFrom,
  dealOrder,
}: {
  deal: DealView;
  mySeat: Seat;
  dealKey: number;
  backWidth: number;
  dealFrom: () => Anchor | null;
  dealOrder: (seat: Seat) => number;
}) {
  const turnUp = useRef<{ key: number; card: CardId } | null>(null);
  if (deal.turnedCard) turnUp.current = { key: dealKey, card: deal.turnedCard };
  const completed = useRef<number | null>(null);
  useEffect(() => {
    if (deal.phase !== 'playing' || deal.taker === null || completed.current === dealKey) return;
    completed.current = dealKey;
    // Une reprise en cours de donne n'a rien à servir.
    if (deal.trick.length > 0 || deal.lastTrick !== null) return;
    const deck = dealFrom();
    if (!deck) return;
    const { launch } = useFlights.getState();
    for (const seat of [0, 1, 2, 3] as Seat[]) {
      if (seat === mySeat) continue;
      const target = anchorBySelector(`[data-seat-hand="${seat}"]`, backWidth);
      if (!target) continue;
      const count = seat === deal.taker ? 2 : 3;
      for (let i = 0; i < count; i++) {
        launch({
          face: null,
          from: deck,
          to: target,
          delay: DEAL.packet + dealOrder(seat) * DEAL.seat * 0.5 + i * DEAL.card * 2,
          transition: SPRING.deal,
        });
      }
      // La vue dit où la retourne est partie (`turnUp.holder`) ; un serveur
      // plus ancien ne le dit pas, et c'est alors le preneur.
      const up = turnUp.current;
      const holder = deal.turnUp ? deal.turnUp.holder : deal.taker;
      const card = deal.turnUp?.card ?? up?.card;
      if (seat === holder && card && up && up.key === dealKey) {
        const from = takeOrigin(`${dealKey}:${card}`);
        if (from) launch({ face: card, hide: true, from, to: target, transition: SPRING.flight });
      }
    }
    // Une fois par donne, au passage en jeu : le reste est lu à cet instant.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deal.phase, deal.taker, dealKey]);
  return null;
}
