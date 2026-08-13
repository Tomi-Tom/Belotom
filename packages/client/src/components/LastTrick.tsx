import { AnimatePresence, motion } from 'motion/react';

import {
  suitOf,
  teamOf,
  type CompletedTrick,
  type PlayerInfo,
  type Seat,
  type Suit,
} from '@belotom/engine';

import { SPRING } from '../anim/tokens.js';
import { positionOf } from '../lib/layout.js';
import { Card } from './Card.js';

const ARROWS: Record<string, string> = { bottom: '↓', right: '→', top: '↑', left: '←' };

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

  return (
    <section
      className={`glass rounded-2xl ${compact ? 'flex items-center gap-3 px-3 py-2' : 'p-3'}`}
      aria-label="Dernier pli"
    >
      <header
        className={compact ? 'flex shrink-0 flex-col' : 'mb-2 flex items-baseline justify-between gap-3'}
      >
        <h2
          className="text-[11px] font-bold tracking-[0.09em]"
          style={{ color: 'var(--text-lo)' }}
        >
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
          <motion.div key={trick.index} className="flex items-end gap-1.5">
            {trick.cards.map((played) => {
              const won = played.seat === trick.winner;
              return (
                <div key={played.card} className="flex flex-col items-center gap-1">
                  <Card
                    layoutId={`${dealKey}:${played.card}`}
                    card={played.card}
                    width={width}
                    trump={trump !== null && suitOf(played.card) === trump}
                    transition={SPRING.collect}
                    style={
                      won
                        ? { boxShadow: '0 0 0 2px var(--gold), var(--shadow-card)' }
                        : { opacity: 0.82 }
                    }
                  />
                  <span
                    className="text-[10px] leading-none"
                    style={{ color: won ? 'var(--gold)' : 'var(--text-lo)' }}
                  >
                    {ARROWS[positionOf(played.seat, mySeat)]}
                  </span>
                </div>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>

      {trick && (
        <p className={compact ? 'text-[11px]' : 'mt-2 text-[11px]'} style={{ color: 'var(--text-mid)' }}>
          Ramassé par{' '}
          <strong style={{ color: ally ? 'var(--color-us)' : 'var(--color-them)' }}>
            {winnerName}
          </strong>
        </p>
      )}
    </section>
  );
}
