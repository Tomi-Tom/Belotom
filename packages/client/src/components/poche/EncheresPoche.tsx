import { motion } from 'motion/react';
import { useRef } from 'react';

import { suitOf, SUITS, type DealView, type Suit } from '@belotom/engine';

import { useLiveSource } from '../../anim/flight.js';
import { SPRING } from '../../anim/tokens.js';
import { suitColor, suitLabel, suitSymbol } from '../../lib/cards.js';
import { useStore } from '../../lib/store.js';
import { Card, CardBack } from '../Card.js';

/**
 * Sur le tapis pendant les enchères : la retourne en grand au premier tour,
 * les trois sous-bocks restants au second. La réponse, elle, se donne en bas,
 * sous le pouce (voir `ActionPoche`).
 */
export function EncheresPoche({
  deal,
  monTour,
  choix,
  largeur,
  onChoix,
}: {
  deal: DealView;
  monTour: boolean;
  choix: Suit | null;
  /** Largeur de la carte retournée. */
  largeur: number;
  onChoix: (suit: Suit) => void;
}) {
  const theme = useStore((state) => state.deckTheme);
  const dealKey = useStore((state) => state.dealKey);
  const retourne = useRef<HTMLDivElement>(null);
  // À la prise, la retourne vole d'ici jusqu'au jeu du preneur.
  useLiveSource(retourne, deal.turnedCard ? `${dealKey}:${deal.turnedCard}` : null);
  const refusee = deal.turnedCard ? suitOf(deal.turnedCard) : null;

  if (deal.round === 1 || !monTour) {
    return (
      <motion.div
        className="encheres-poche"
        exit={{ opacity: 0, transition: { duration: 0.16 } }}
        data-refusee={deal.round === 2 ? 'true' : undefined}
      >
        <div className="encheres-poche__talon">
          <CardBack width={largeur * 0.94} style={{ rotate: -7, x: -largeur * 0.22 }} />
        </div>
        {deal.turnedCard && (
          <motion.div
            ref={retourne}
            className="encheres-poche__retourne"
            initial={{ rotateY: 180, opacity: 0 }}
            animate={{ rotateY: 0, opacity: 1 }}
            transition={{ duration: 0.42, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
            style={{ transformPerspective: 700, x: largeur * 0.18 }}
          >
            <Card card={deal.turnedCard} width={largeur} />
          </motion.div>
        )}
      </motion.div>
    );
  }

  return (
    <motion.div className="encheres-poche" exit={{ opacity: 0, transition: { duration: 0.16 } }}>
      <div className="encheres-poche__bocks" role="group" aria-label="Choisir un atout">
        {SUITS.filter((suit) => suit !== refusee).map((suit, index) => (
          <motion.button
            key={suit}
            type="button"
            className="bock-poche"
            aria-pressed={choix === suit}
            onClick={() => onChoix(suit)}
            style={{ color: suitColor(suit, theme) }}
            initial={{ y: -30, rotate: (index - 1) * 24, opacity: 0 }}
            animate={{ y: choix === suit ? -8 : 0, rotate: choix === suit ? 0 : (index - 1) * 6, opacity: 1 }}
            transition={{ ...SPRING.badge, delay: choix === null ? 0.06 * index : 0 }}
          >
            <span aria-hidden="true">{suitSymbol(suit)}</span>
            <small>{suitLabel(suit)}</small>
          </motion.button>
        ))}
      </div>
    </motion.div>
  );
}
