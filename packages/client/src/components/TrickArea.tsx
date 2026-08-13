import { AnimatePresence, motion } from 'motion/react';

import { suitOf, type Card as CardId, type PlayedCard, type Seat, type Suit } from '@belotom/engine';

import { DEAL_DURATION_MS, SPRING } from '../anim/tokens.js';
import { suitLabel, suitSymbol } from '../lib/cards.js';
import { positionOf, type Position } from '../lib/layout.js';
import { Card, CardBack } from './Card.js';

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
  /** Paquet et carte retournée, visibles pendant les enchères. */
  turnedCard: CardId | null;
}

export function TrickArea({
  cards,
  mySeat,
  trump,
  width,
  dealKey,
  winner,
  winnerPoints,
  turnedCard,
}: TrickAreaProps) {
  const reach = { x: width * 1.02, y: width * 0.94 };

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
      style={{ width: width * 3.2, height: width * 3.2 }}
      aria-label="Pli en cours"
    >
      {/* Le centre du tapis reste vide entre deux cartes : on y pose l'enseigne
          d'atout en filigrane. Elle occupe l'espace et rappelle en permanence
          la couleur du contrat, sans rien ajouter à lire. */}
      <div className="pointer-events-none absolute inset-0 grid place-items-center" style={{ zIndex: 0 }}>
        <div
          className="rounded-full"
          style={{
            width: width * 3.05,
            height: width * 3.05,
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
              style={{ fontSize: width * 1.55, color: 'var(--gold)' }}
            >
              {suitSymbol(trump)}
              <span className="sr-only">Atout {suitLabel(trump)}</span>
            </motion.span>
          )}
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {turnedCard && (
          <Centered key="talon" z={30}>
            {/* Décalé vers le haut : le panneau d'enchères occupe le bas du
                tapis, et la retourne ne doit pas passer dessous. */}
            <motion.div
              className="flex items-center gap-3"
              initial={{ opacity: 0, scale: 0.9, y: -width * 0.2 }}
              animate={{ opacity: 1, scale: 1, y: -width * 0.2 }}
              exit={{ opacity: 0, scale: 0.85, transition: { duration: 0.24 } }}
            >
              <div className="relative">
                <CardBack width={width * 0.9} style={{ rotate: -4 }} />
                <CardBack
                  width={width * 0.9}
                  className="absolute inset-0"
                  style={{ rotate: 3, x: 2, y: 2 }}
                />
              </div>
              {/* La retourne ne se dévoile qu'une fois les vingt cartes
                  servies : c'est elle qui ouvre les enchères. */}
              <motion.div
                initial={{ rotateY: 180, opacity: 0 }}
                animate={{ rotateY: 0, opacity: 1 }}
                transition={{
                  duration: 0.55,
                  delay: DEAL_DURATION_MS / 1000,
                  ease: [0.22, 1, 0.36, 1],
                }}
                style={{ transformStyle: 'preserve-3d' }}
              >
                <Card card={turnedCard} width={width} />
              </motion.div>
            </motion.div>
          </Centered>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {winner !== null && (
          <Centered key="gain" z={60}>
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
          <Centered key={played.card} z={40 + index}>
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
              animate={{
                x: offset.x,
                y: offset.y,
                rotate: TILT[position],
                opacity: 1,
                scale: isWinner ? 1.08 : 1,
              }}
              transition={SPRING.flight}
            >
              <Card
                card={played.card}
                width={width}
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
