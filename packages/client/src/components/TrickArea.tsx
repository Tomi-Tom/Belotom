import { AnimatePresence, motion, type TargetAndTransition, type Transition } from 'motion/react';
import { useRef } from 'react';

import { suitOf, type Card as CardId, type PlayedCard, type Seat, type Suit } from '@belotom/engine';

import { anchorBySelector, useFlightLanding, useFlightSource, type Anchor } from '../anim/flight.js';

import { SPRING, Z, zTrickCard, type TrickPhase } from '../anim/tokens.js';
import { carteJouee, panDe } from '../audio/bruitages.js';
import { suitLabel, suitSymbol } from '../lib/cards.js';
import { positionOf, trickGeometry, type Position } from '../lib/layout.js';
import { Card } from './Card.js';

/** Léger désaxement par siège : on suggère l'orientation sans rendre illisible. */
const TILT: Record<Position, number> = { bottom: 2, right: -7, top: -3, left: 7 };

interface TrickAreaProps {
  cards: readonly PlayedCard[];
  mySeat: Seat;
  trump: Suit | null;
  width: number;
  dealKey: number;
  /**
   * Le gagnant du pli, une fois la quatrième carte posée : sa carte est mise
   * en valeur pendant la lecture (`read`), puis le pli se regroupe vers lui
   * (`gather`).
   */
  winner: Seat | null;
  phase: TrickPhase | null;
  /** Points du pli qu'on vient de remporter, à envoyer vers son gagnant. */
  winnerPoints: number;
  /**
   * Huitième pli : le gagnant marque aussi le dix de der. Un badge « +10 de
   * der » le dit pendant la lecture, que le moteur allonge pour lui
   * (`DISPLAY_HOLD.lastTrickBonus`), puis part avec le pli.
   */
  lastTrickBonus?: boolean;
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
  phase,
  winnerPoints,
  lastTrickBonus = false,
  containerWidth,
  containerHeight,
}: TrickAreaProps) {
  // Le galbe cède avant le contenu : si la case se réduit, les cartes qui s'y
  // trouvent se réduisent avec elle plutôt que de déborder sur les sièges.
  const { box: boxSize, card: effectiveWidth, reach } = trickGeometry(
    width,
    containerWidth,
    containerHeight,
  );

  /*
   * Le pli se ramasse à la main : une fois lu, les quatre cartes glissent
   * vers le gagnant en se resserrant en paquet, avec le bruit du carton sur
   * le feutre (il sonne depuis la file d'affichage, voir `audio/declencheurs`).
   * Elles restent sur le tapis, du côté du gagnant — c'est de là qu'elles
   * s'envolent ensuite vers l'encart du dernier pli.
   */
  const gathering = phase === 'gather' && winner !== null;
  const reading = winner !== null && !gathering;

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
      data-table-center
      data-collecting={gathering ? 'true' : undefined}
      data-trick-phase={phase ?? undefined}
    >
      {/* Le centre du tapis reste vide entre deux cartes : on y pose l'enseigne
          d'atout en filigrane. Elle occupe l'espace et rappelle en permanence
          la couleur du contrat, sans rien ajouter à lire. */}
      <div className="pointer-events-none absolute inset-0 grid place-items-center" style={{ zIndex: Z.table }}>
        <div
          className="rounded-full"
          style={{
            width: boxSize,
            height: boxSize,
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
        {gathering && (
          <Centered key="gain" z={zTrickCard(5)}>
            {/* Les points quittent le tapis dans la direction du gagnant :
                on voit où va le pli avant même qu'il ne soit ramassé. */}
            <motion.span
              className="tnum rounded-full px-3 py-1 text-base font-bold"
              style={{ background: 'var(--gold)', color: '#000' }}
              // Un événement : il rebondit une fois, puis file vers le
              // gagnant en même temps que le pli.
              initial={{ opacity: 0, scale: 0.5, x: 0, y: 0 }}
              animate={{
                opacity: 1,
                scale: 1,
                x: offsetFor(positionOf(winner, mySeat)).x * 0.9,
                y: offsetFor(positionOf(winner, mySeat)).y * 0.9,
              }}
              exit={{ opacity: 0, transition: { duration: 0.12 } }}
              transition={SPRING.badge}
            >
              +{winnerPoints}
            </motion.span>
          </Centered>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {lastTrickBonus && winner !== null && (
          <Centered key="der" z={zTrickCard(6)}>
            {/* Au centre du tapis pendant la lecture, entre les quatre
                cartes : c'est là que le regard se pose. Il part ensuite vers
                le gagnant, juste sous les points du pli. */}
            <motion.span
              className="tnum rounded-full px-3 py-1 text-base font-bold whitespace-nowrap"
              style={{
                background: 'var(--color-surface-2)',
                color: 'var(--gold)',
                boxShadow: 'inset 0 0 0 1.5px var(--gold), 0 6px 18px -6px rgb(0 0 0 / 0.6)',
              }}
              initial={{ opacity: 0, scale: 0.5, x: 0, y: 0 }}
              animate={
                gathering
                  ? {
                      opacity: 1,
                      scale: 0.9,
                      x: offsetFor(positionOf(winner, mySeat)).x * 0.9,
                      y: offsetFor(positionOf(winner, mySeat)).y * 0.9 + 34,
                    }
                  : { opacity: 1, scale: 1, x: 0, y: 0 }
              }
              exit={{ opacity: 0, transition: { duration: 0.12 } }}
              transition={SPRING.badge}
            >
              +10 de der
            </motion.span>
          </Centered>
        )}
      </AnimatePresence>

      {/* Pas d'`AnimatePresence` ici : quand le pli est ramassé, les cartes
          doivent quitter le tapis dans le rendu même où elles apparaissent
          dans l'encart « dernier pli », pour que leur départ y soit trouvé et
          qu'elles y volent (voir `anim/flight.ts`). */}
      {cards.map((played, index) => {
        const position = positionOf(played.seat, mySeat);
        const offset = offsetFor(position);
        const isWinner = winner !== null && played.seat === winner;
        const mine = played.seat === mySeat;
        const toward = winner === null ? offset : offsetFor(positionOf(winner, mySeat));
        return (
          // Pendant la lecture, la carte maîtresse passe devant les autres :
          // c'est elle qu'on doit voir entière.
          <Centered key={played.card} z={isWinner && reading ? zTrickCard(4) : zTrickCard(index)}>
            <TrickCard
              flightKey={`${dealKey}:${played.card}`}
              card={played.card}
              width={effectiveWidth}
              trump={trump !== null && suitOf(played.card) === trump}
              // Ma carte part de ma main (son départ a été noté quand elle
              // l'a quittée) ; celle d'un adversaire part de son jeu, de dos,
              // et se retourne en route.
              fallback={mine ? undefined : () => anchorBySelector(`[data-seat-hand="${played.seat}"]`)}
              flip={!mine}
              pan={panDe(played.seat, mySeat)}
              transition={mine ? SPRING.play : SPRING.flight}
              animate={
                gathering
                  ? {
                      // Regroupées en paquet du côté du gagnant, sans quitter
                      // le tapis : la main qui ramasse, pas quatre cartes qui
                      // s'effacent chacune de son côté.
                      x: toward.x * 0.55 + (index - 1.5) * 3,
                      y: toward.y * 0.55 + (index - 1.5) * 2,
                      rotate: TILT[positionOf(winner, mySeat)] + (index - 1.5) * 4,
                      scale: 0.96,
                    }
                  : {
                      x: offset.x,
                      y: offset.y,
                      rotate: TILT[position],
                      // La carte maîtresse se soulève d'un cran, le temps de
                      // la lecture.
                      scale: isWinner ? 1.07 : 1,
                    }
              }
              cardTransition={gathering ? SPRING.collect : SPRING.flight}
              highlight={isWinner}
            />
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

interface TrickCardProps {
  flightKey: string;
  card: CardId;
  width: number;
  trump: boolean;
  fallback: (() => Anchor | null) | undefined;
  flip: boolean;
  /** D'où vient le bruit de la carte posée. */
  pan: number;
  transition: Transition;
  animate: TargetAndTransition;
  cardTransition: Transition;
  highlight: boolean;
}

/**
 * Une carte du pli. Elle naît à sa place sur le tapis, cachée, pendant que sa
 * copie vole jusqu'à elle dans la couche de vol ; et quand le pli est ramassé,
 * sa place est notée pour que l'encart du dernier pli la fasse voler à son tour.
 */
function TrickCard({
  flightKey,
  card,
  width,
  trump,
  fallback,
  flip,
  pan,
  transition,
  animate,
  cardTransition,
  highlight,
}: TrickCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  useFlightSource(ref, flightKey);
  // Le carton sur le feutre, au contact — pour les quatre joueurs.
  useFlightLanding(ref, flightKey, {
    face: card,
    trump,
    fallback,
    flip,
    transition,
    onTouch: () => carteJouee(pan),
  });
  return (
    <motion.div ref={ref} data-trick-card={card} initial={false} animate={animate} transition={cardTransition}>
      <Card
        card={card}
        width={width}
        trump={trump}
        style={highlight ? { boxShadow: '0 0 0 2px var(--gold), var(--shadow-card-lift)' } : undefined}
      />
    </motion.div>
  );
}
