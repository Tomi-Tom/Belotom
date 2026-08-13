import { AnimatePresence } from 'motion/react';

import { sortHand, suitOf, type Card as CardId, type Suit } from '@belotom/engine';

import { fanTransform } from '../lib/layout.js';
import { Card } from './Card.js';

interface HandProps {
  cards: readonly CardId[];
  playable: readonly CardId[];
  trump: Suit | null;
  width: number;
  /** Change à chaque donne : rejoue l'animation de distribution. */
  dealKey: number;
  myTurn: boolean;
  onPlay: (card: CardId) => void;
}

export function Hand({ cards, playable, trump, width, dealKey, myTurn, onPlay }: HandProps) {
  const ordered = sortHand(cards, trump);
  const playableSet = new Set(playable);

  return (
    <div
      className="relative flex items-center justify-center"
      style={{ height: width * 1.42 + 44 }}
      role="group"
      aria-label="Votre main"
    >
      {/* Pas de `initial={false}` : la toute première donne doit se distribuer
          comme les suivantes, y compris après une reconnexion. */}
      <AnimatePresence>
        {ordered.map((card, index) => {
          const { angle, lift, offset } = fanTransform(index, ordered.length, width);
          const isPlayable = playableSet.has(card);
          return (
            <Card
              key={card}
              layoutId={`${dealKey}:${card}`}
              card={card}
              width={width}
              trump={trump !== null && suitOf(card) === trump}
              muted={myTurn && !isPlayable}
              onSelect={isPlayable ? onPlay : undefined}
              style={{
                marginInline: -offset / 2,
                zIndex: 10 + index,
                transformOrigin: '50% 130%',
              }}
              initial={{ y: -260, opacity: 0, scale: 0.72, rotate: 0 }}
              animate={{ y: lift, opacity: 1, scale: 1, rotate: angle }}
              exit={{ y: -40, opacity: 0, scale: 0.9, transition: { duration: 0.18 } }}
              whileHover={isPlayable ? { y: lift - 22, scale: 1.04, zIndex: 40 } : undefined}
              transition={{
                type: 'spring',
                stiffness: 340,
                damping: 30,
                delay: index * 0.055,
              }}
            />
          );
        })}
      </AnimatePresence>
    </div>
  );
}
