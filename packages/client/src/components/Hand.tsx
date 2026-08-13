import { AnimatePresence } from 'motion/react';
import { useState } from 'react';

import { sortHand, suitOf, type Card as CardId, type Suit } from '@belotom/engine';

import { DEAL_STAGGER, REFUSAL_SHAKE_MS, SPRING } from '../anim/tokens.js';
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
  /** Vrai quand ce n'est pas le tour du joueur : la main recule d'un cran. */
  idle: boolean;
  onPlay: (card: CardId) => void;
  /** Appelé quand le joueur tente une carte interdite. */
  onRefuse: (card: CardId) => void;
}

export function Hand({
  cards,
  playable,
  trump,
  width,
  dealKey,
  myTurn,
  idle,
  onPlay,
  onRefuse,
}: HandProps) {
  const ordered = sortHand(cards, trump);
  const playableSet = new Set(playable);
  // Le refus se voit autant qu'il se lit : la carte tressaute sur place.
  const [refused, setRefused] = useState<CardId | null>(null);

  const refuse = (card: CardId) => {
    setRefused(card);
    setTimeout(() => setRefused((current) => (current === card ? null : current)), REFUSAL_SHAKE_MS);
    onRefuse(card);
  };

  return (
    <div
      className={`relative flex items-center justify-center ${idle ? 'hand--idle' : ''}`}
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
              interactive={myTurn && isPlayable}
              onSelect={myTurn && isPlayable ? onPlay : refuse}
              style={{
                marginInline: -offset / 2,
                zIndex: 10 + index,
                transformOrigin: '50% 130%',
              }}
              initial={{ y: -260, opacity: 0, scale: 0.72, rotate: 0 }}
              animate={{
                y: lift,
                opacity: 1,
                scale: 1,
                rotate: angle,
                x: refused === card ? [0, -7, 7, -5, 5, 0] : 0,
              }}
              // Aucune sortie : la carte jouée doit voyager vers le centre par
              // son `layoutId`, pas s'effacer sur place.
              whileHover={isPlayable ? { y: lift - 22, scale: 1.04, zIndex: 40 } : undefined}
              transition={{ ...SPRING.card, delay: index * DEAL_STAGGER }}
            />
          );
        })}
      </AnimatePresence>
    </div>
  );
}
