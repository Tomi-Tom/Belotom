import { AnimatePresence, motion } from 'motion/react';

import { teamOf, type PlayerInfo, type Seat } from '@belotom/engine';

import { SPRING } from '../anim/tokens.js';
import { TimerBar } from './TimerBar.js';

interface TurnBannerProps {
  /** Siège qui doit parler ou jouer. */
  turn: Seat;
  mySeat: Seat;
  players: readonly PlayerInfo[];
  /** Faux pendant une pause ou une fin de donne : personne n'a la main. */
  active: boolean;
  /** Aux enchères on parle, ensuite on joue : le bandeau le dit. */
  bidding: boolean;
  /** Échéance du tour courant, pour la barre de temps. */
  deadline: number | null;
  turnDurationMs: number;
}

/**
 * Bandeau du tour, juste au-dessus de la main.
 *
 * Le halo du siège actif se voit de loin, mais il est à l'autre bout de la
 * table : quand c'est à soi, le regard est sur ses cartes. Le bandeau met la
 * réponse là où l'oeil se trouve déjà.
 */
export function TurnBanner({
  turn,
  mySeat,
  players,
  active,
  bidding,
  deadline,
  turnDurationMs,
}: TurnBannerProps) {
  const mine = turn === mySeat;
  const player = players.find((candidate) => candidate.seat === turn);
  const accent = teamOf(turn) === teamOf(mySeat) ? 'var(--color-us)' : 'var(--color-them)';

  return (
    <div className="flex h-14 flex-col items-center justify-center gap-1.5" aria-live="polite">
      <AnimatePresence mode="wait">
        {active && (
          <motion.div
            key={mine ? 'mine' : `theirs-${turn}`}
            initial={{ y: 6, opacity: 0, scale: 0.96 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: -4, opacity: 0 }}
            transition={SPRING.badge}
            className={
              mine
                ? 'turn-banner--mine rounded-full px-5 py-1.5'
                : 'glass flex items-center gap-2 rounded-full px-3.5 py-1.5'
            }
            style={mine ? { background: 'var(--gold)' } : undefined}
          >
            {mine ? (
              <span className="text-sm font-bold tracking-[0.14em] text-black">
                {bidding ? 'À VOUS DE PARLER' : 'À VOUS DE JOUER'}
              </span>
            ) : (
              <>
                <span className="size-2 rounded-full" style={{ background: accent }} aria-hidden />
                <span className="text-sm" style={{ color: 'var(--text-mid)' }}>
                  Au tour de{' '}
                  <strong style={{ color: accent }}>{player?.name ?? '…'}</strong>
                </span>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* La barre se remplit jusqu'à l'échéance du tour : le temps qui passe
          se perçoit du coin de l'oeil, sans quitter ses cartes des yeux. */}
      {active && (
        <TimerBar
          deadline={deadline}
          totalMs={turnDurationMs}
          accent={mine ? 'var(--gold)' : accent}
          width={mine ? 210 : 170}
          label={mine ? 'Temps restant pour jouer' : `Temps restant pour ${player?.name ?? 'le joueur'}`}
        />
      )}
    </div>
  );
}
