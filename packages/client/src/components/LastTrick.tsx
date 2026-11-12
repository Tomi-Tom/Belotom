import { AnimatePresence, motion } from 'motion/react';
import { useRef } from 'react';

import {
  suitOf,
  type Card as CardId,
  teamOf,
  type CompletedTrick,
  type PlayerInfo,
  type Seat,
  type Suit,
} from '@belotom/engine';

import { useFlightLanding } from '../anim/flight.js';
import { SPRING } from '../anim/tokens.js';
import { positionOf, type Position } from '../lib/layout.js';
import { Card } from './Card.js';

interface LastTrickProps {
  trick: CompletedTrick | null;
  mySeat: Seat;
  trump: Suit | null;
  players: readonly PlayerInfo[];
  width: number;
  dealKey: number;
  compact: boolean;
}

/**
 * Encart permanent du dernier pli terminé.
 *
 * C'est une surface persistante, pas une notification : on doit pouvoir y
 * revenir à tout moment pendant le pli suivant. Les cartes qui viennent d'être
 * ramassées y atterrissent via l'animation partagée du centre de table.
 *
 * Elles y reprennent leurs positions de jeu — celle du voisin de gauche à
 * gauche, celle d'en face en haut — comme sur le tapis en miniature. Lire « qui
 * a joué quoi » redevient alors un simple coup d'oeil, là où une rangée de
 * quatre cartes obligeait à déchiffrer un repère par carte.
 */
export function LastTrick({
  trick,
  mySeat,
  trump,
  players,
  width,
  dealKey,
  compact,
}: LastTrickProps) {
  const winnerName =
    trick === null ? null : (players.find((player) => player.seat === trick.winner)?.name ?? '—');
  const ally = trick !== null && teamOf(trick.winner) === teamOf(mySeat);

  // L'écartement est calibré sur l'index du coin haut-gauche : c'est lui qui
  // identifie la carte, il ne doit jamais passer sous une voisine.
  const reach = { x: width * 0.92, y: width * 0.86 };
  const box = { width: width + reach.x * 2, height: width * 1.42 + reach.y * 2 };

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
    <section
      className={`glass rounded-2xl ${compact ? 'flex items-center gap-3 px-3 py-2' : 'p-3'}`}
      aria-label="Dernier pli"
    >
      <header
        className={
          compact ? 'flex shrink-0 flex-col' : 'mb-1 flex items-baseline justify-between gap-3'
        }
      >
        <h2 className="text-[11px] font-bold tracking-[0.09em]" style={{ color: 'var(--text-lo)' }}>
          DERNIER PLI
        </h2>
        {trick && (
          <span className="tnum text-[11px] font-bold" style={{ color: 'var(--gold)' }}>
            +{trick.points}
          </span>
        )}
      </header>

      {/* Surtout pas de `mode="wait"` : il retarderait le montage des cartes
          jusqu'à la fin de la sortie des précédentes, et l'animation partagée
          depuis le centre de la table n'aurait plus de cible. */}
      <AnimatePresence>
        {trick === null ? (
          <motion.p
            key="empty"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="py-2 text-xs"
            style={{ color: 'var(--text-lo)' }}
          >
            Aucun pli joué pour l’instant.
          </motion.p>
        ) : (
          <motion.div key={trick.index} className="relative mx-auto" style={box}>
            {/* La carte gagnante est écrite en dernier : l'ordre du DOM la
                pose au-dessus des trois autres, sans z-index à elle. */}
            {[...trick.cards]
              .sort((a, b) => Number(a.seat === trick.winner) - Number(b.seat === trick.winner))
              .map((played) => {
              const won = played.seat === trick.winner;
              const offset = offsetFor(positionOf(played.seat, mySeat));
              const name = players.find((player) => player.seat === played.seat)?.name ?? '';
              return (
                <div key={played.card} className="absolute inset-0 grid place-items-center">
                  <LastTrickCard
                    flightKey={`${dealKey}:${played.card}`}
                    card={played.card}
                    width={width}
                    trump={trump !== null && suitOf(played.card) === trump}
                    animate={{ x: offset.x, y: offset.y }}
                    style={
                      won
                        ? { boxShadow: '0 0 0 2px var(--gold), var(--shadow-card-lift)' }
                        : { opacity: 0.92 }
                    }
                  />
                  <span className="sr-only">
                    {name} : {played.card}
                    {won ? ' (ramasse le pli)' : ''}
                  </span>
                </div>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>

      {trick && (
        <p
          className={compact ? 'text-[11px]' : 'mt-1 text-center text-[11px]'}
          style={{ color: 'var(--text-mid)' }}
        >
          Ramassé par{' '}
          <strong style={{ color: ally ? 'var(--color-us)' : 'var(--color-them)' }}>
            {winnerName}
          </strong>
        </p>
      )}
    </section>
  );
}

/**
 * Une carte rangée dans l'encart. Elle arrive du tapis par la couche de vol :
 * cachée à sa place jusqu'à ce que sa copie l'y rejoigne.
 */
function LastTrickCard({
  flightKey,
  card,
  width,
  trump,
  animate,
  style,
}: {
  flightKey: string;
  card: CardId;
  width: number;
  trump: boolean;
  animate: { x: number; y: number };
  style: React.CSSProperties;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useFlightLanding(ref, flightKey, { face: card, trump, transition: SPRING.collect });
  return (
    <Card ref={ref} card={card} width={width} trump={trump} initial={false} animate={animate} style={style} />
  );
}
