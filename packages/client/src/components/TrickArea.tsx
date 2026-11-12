import { AnimatePresence, motion } from 'motion/react';
import { useEffect } from 'react';

import { suitOf, type PlayedCard, type Seat, type Suit } from '@belotom/engine';

import { SPRING, Z, zTrickCard } from '../anim/tokens.js';
import { ramasse } from '../audio/bruitages.js';
import { suitLabel, suitSymbol } from '../lib/cards.js';
import { clampBoxSize, positionOf, type Position } from '../lib/layout.js';
import { Card } from './Card.js';

/** Léger désaxement par siège : on suggère l'orientation sans rendre illisible. */
const TILT: Record<Position, number> = { bottom: 2, right: -7, top: -3, left: 7 };

interface TrickAreaProps {
  cards: readonly PlayedCard[];
  mySeat: Seat;
  trump: Suit | null;
  width: number;
  dealKey: number;
  /** Renseigné pendant la pause de lecture : met en avant la carte maîtresse. */
  winner: Seat | null;
  /** Points du pli qu'on vient de remporter, à envoyer vers son gagnant. */
  winnerPoints: number;
  /** Taille réelle de la cellule qui contient le tapis, mesurée par le parent. */
  containerWidth: number;
  containerHeight: number;
}

export function TrickArea({
  cards,
  mySeat,
  trump,
  width,
  dealKey,
  winner,
  winnerPoints,
  containerWidth,
  containerHeight,
}: TrickAreaProps) {
  const boxSize = clampBoxSize(width * 3.2, containerWidth, containerHeight);
  // Le galbe cède avant le contenu : si la boîte se réduit, les cartes qui
  // s'y trouvent se réduisent avec elle plutôt que de continuer à déborder.
  const effectiveWidth = boxSize / 3.2;
  const reach = { x: effectiveWidth * 1.02, y: effectiveWidth * 0.94 };

  /*
   * Le pli se ramasse à la main : au moment où le gagnant est désigné, les
   * quatre cartes glissent vers lui en se resserrant en éventail, avec le
   * bruit du carton sur le feutre. Elles ne se contentaient jusqu'ici que de
   * rester en place puis de disparaître — un pli qui s'évapore n'a jamais été
   * ramassé par personne.
   */
  useEffect(() => {
    if (winner === null) return;
    ramasse();
  }, [winner]);

  const offsetFor = (position: Position): { x: number; y: number } => {
    switch (position) {
      case 'bottom':
        return { x: 0, y: reach.y };
      case 'top':
        return { x: 0, y: -reach.y };
      case 'left':
        return { x: -reach.x, y: 0 };
      case 'right':
        return { x: reach.x, y: 0 };
    }
  };

  return (
    <div
      className="relative"
      style={{ width: boxSize, height: boxSize }}
      aria-label="Pli en cours"
      data-collecting={winner !== null ? 'true' : undefined}
    >
      {/* Le centre du tapis reste vide entre deux cartes : on y pose l'enseigne
          d'atout en filigrane. Elle occupe l'espace et rappelle en permanence
          la couleur du contrat, sans rien ajouter à lire. */}
      <div className="pointer-events-none absolute inset-0 grid place-items-center" style={{ zIndex: Z.table }}>
        <div
          className="rounded-full"
          style={{
            width: effectiveWidth * 3.05,
            height: effectiveWidth * 3.05,
            boxShadow: 'inset 0 0 0 1px rgb(255 255 255 / 0.05)',
            background: 'radial-gradient(circle, rgb(255 255 255 / 0.035) 0%, transparent 70%)',
          }}
        />
        <AnimatePresence>
          {trump && (
            <motion.span
              key={trump}
              initial={{ opacity: 0, scale: 0.7 }}
              animate={{ opacity: 0.32, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
              className="absolute leading-none select-none"
              style={{ fontSize: effectiveWidth * 1.55, color: 'var(--gold)' }}
            >
              {suitSymbol(trump)}
              <span className="sr-only">Atout {suitLabel(trump)}</span>
            </motion.span>
          )}
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {winner !== null && (
          <Centered key="gain" z={zTrickCard(4)}>
            {/* Les points quittent le tapis dans la direction du gagnant :
                on voit où va le pli avant même qu'il ne soit ramassé. */}
            <motion.span
              className="tnum rounded-full px-3 py-1 text-base font-bold"
              style={{ background: 'var(--gold)', color: '#000' }}
              initial={{ opacity: 0, scale: 0.6, x: 0, y: 0 }}
              animate={{
                opacity: [0, 1, 1, 0],
                scale: [0.6, 1.15, 1, 0.9],
                x: offsetFor(positionOf(winner, mySeat)).x * 2.4,
                y: offsetFor(positionOf(winner, mySeat)).y * 2.4,
              }}
              exit={{ opacity: 0 }}
              transition={{ duration: 1.15, times: [0, 0.18, 0.6, 1], ease: 'easeOut' }}
            >
              +{winnerPoints}
            </motion.span>
          </Centered>
        )}
      </AnimatePresence>

      {/* Pas d'`AnimatePresence` ici : quand le pli est ramassé, les cartes
          doivent disparaître dans la même frame que leur réapparition dans
          l'encart « dernier pli », pour que l'animation partagée les y emmène
          au lieu de les faire simplement disparaître. */}
      {cards.map((played, index) => {
        const position = positionOf(played.seat, mySeat);
        const offset = offsetFor(position);
        const isWinner = winner !== null && played.seat === winner;
        return (
          <Centered key={played.card} z={zTrickCard(index)}>
            <motion.div
              layoutId={`${dealKey}:${played.card}`}
              // Une carte adverse n'a pas d'origine partagée : on la fait
              // partir de derrière son propriétaire, hors de la zone du pli.
              // Pour la carte du joueur local, `layoutId` prend le relais
              // depuis sa main.
              initial={{
                x: offset.x * 4.6,
                y: offset.y * 4.6,
                rotate: TILT[position] * 3,
                opacity: 0,
                scale: 0.6,
              }}
              animate={
                winner === null
                  ? {
                      x: offset.x,
                      y: offset.y,
                      rotate: TILT[position],
                      opacity: 1,
                      scale: 1,
                    }
                  : {
                      // Vers le gagnant, en éventail resserré : c'est le geste
                      // de la main qui rassemble, pas quatre cartes qui
                      // s'effacent chacune de son côté.
                      x: offsetFor(positionOf(winner, mySeat)).x * 1.4 + index * 6,
                      y: offsetFor(positionOf(winner, mySeat)).y * 1.4,
                      rotate: TILT[position] * 4 + index * 8,
                      opacity: 1,
                      scale: isWinner ? 1.08 : 1,
                    }
              }
              transition={SPRING.flight}
            >
              <Card
                card={played.card}
                width={effectiveWidth}
                trump={trump !== null && suitOf(played.card) === trump}
                style={
                  isWinner
                    ? { boxShadow: '0 0 0 2px var(--gold), var(--shadow-card-lift)' }
                    : undefined
                }
              />
            </motion.div>
          </Centered>
        );
      })}
    </div>
  );
}

/** Couche pleine taille qui centre son contenu : la translation part du centre. */
function Centered({ children, z }: { children: React.ReactNode; z: number }) {
  return (
    <div className="pointer-events-none absolute inset-0 grid place-items-center" style={{ zIndex: z }}>
      {children}
    </div>
  );
}
