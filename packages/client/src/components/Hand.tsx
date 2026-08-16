import { AnimatePresence } from 'motion/react';
import { useState } from 'react';

import { sortHand, suitOf, type Card as CardId, type Suit } from '@belotom/engine';

import { DEAL, dealDelay, REFUSAL_SHAKE_MS, SPRING } from '../anim/tokens.js';
import { fanTransform } from '../lib/layout.js';
import { Card } from './Card.js';

interface HandProps {
  cards: readonly CardId[];
  playable: readonly CardId[];
  trump: Suit | null;
  /**
   * Couleur envisagée pendant les enchères : la carte retournée au premier
   * tour, celle que le joueur pointe au second. Les cartes concernées prennent
   * la parure de l'atout, puisque c'est exactement ce qu'elles deviendraient —
   * on décide en voyant sa future force, pas en la reconstituant de tête.
   */
  previewSuit?: Suit | null;
  width: number;
  /** Change à chaque donne : rejoue l'animation de distribution. */
  dealKey: number;
  /** Rang du joueur dans l'ordre de service, pour cadencer la distribution. */
  dealOrder: number;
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
  previewSuit = null,
  width,
  dealKey,
  dealOrder,
  myTurn,
  idle,
  onPlay,
  onRefuse,
}: HandProps) {
  // Pendant les encheres, `trump` est encore nul : la couleur envisagee tient
  // sa place, pour l'ordre de la main comme pour le lisere dore.
  const shownTrump = trump ?? previewSuit;
  const ordered = sortHand(cards, shownTrump);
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
      className={`relative flex items-center justify-center ${idle ? 'hand--idle' : ''} ${
        playable.length > 1 && playable.length === cards.length ? 'hand--all-playable' : ''
      }`}
      style={{ height: width * 1.42 + 56 }}
      role="group"
      aria-label="Votre main"
    >
      {/* Pas de `initial={false}` : la toute première donne doit se distribuer
          comme les suivantes, y compris après une reconnexion.

          La clé porte le numéro de donne, et pas seulement la carte : sans
          cela, une carte redonnée à l'identique — ce qui arrive à chaque
          redonne, et systématiquement quand personne n'a pris — resterait
          montée d'une donne sur l'autre et ne repartirait jamais du paquet. On
          voyait alors une distribution à moitié jouée, avec des trous dans
          l'éventail. */}
      <AnimatePresence>
        {ordered.map((card, index) => {
          const { angle, lift, offset } = fanTransform(index, ordered.length, width);
          const isPlayable = playableSet.has(card);
          return (
            <Card
              key={`${dealKey}:${card}`}
              layoutId={`${dealKey}:${card}`}
              card={card}
              width={width}
              trump={shownTrump !== null && suitOf(card) === shownTrump}
              muted={myTurn && !isPlayable}
              interactive={myTurn && isPlayable}
              onSelect={myTurn && isPlayable ? onPlay : refuse}
              style={{
                marginInline: -offset / 2,
                zIndex: 10 + index,
                transformOrigin: '50% 130%',
              }}
              // Chaque carte arrive du paquet, posée au centre du tapis, et
              // se retourne en fin de course.
              initial={{
                y: -width * DEAL.travel,
                opacity: 0,
                scale: 0.62,
                rotate: 0,
                rotateY: -75,
              }}
              animate={{
                y: lift,
                opacity: 1,
                scale: 1,
                rotate: angle,
                rotateY: 0,
                x: refused === card ? [0, -7, 7, -5, 5, 0] : 0,
              }}
              // Aucune sortie : la carte jouée doit voyager vers le centre par
              // son `layoutId`, pas s'effacer sur place.
              whileHover={isPlayable ? { y: lift - 22, scale: 1.04, zIndex: 40 } : undefined}
              transition={{ ...SPRING.card, delay: dealDelay(dealOrder, index) }}
            />
          );
        })}
      </AnimatePresence>
    </div>
  );
}
