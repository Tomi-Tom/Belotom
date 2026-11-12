import { AnimatePresence, motion } from 'motion/react';

import { type PlayerInfo, type Seat } from '@belotom/engine';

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
  /** Fenêtre basse : le bandeau se fait mince. */
  slim?: boolean;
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
  slim = false,
}: TurnBannerProps) {
  const mine = turn === mySeat;
  const player = players.find((candidate) => candidate.seat === turn);

  return (
    <div
      className={`flex flex-col items-center justify-center ${slim ? 'h-9 gap-0.5' : 'h-14 gap-1.5'}`}
      aria-live="polite"
    >
      <AnimatePresence mode="wait">
        {active && (
          <motion.div
            key={mine ? 'mine' : `theirs-${turn}`}
            initial={{ y: 6, opacity: 0, scale: 0.96 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: -4, opacity: 0 }}
            // Il revient à chaque tour : un rebond à chaque fois finit par se
            // banaliser. Il arrive posé.
            transition={SPRING.spotlight}
            className={mine ? 'turn-banner--mine rounded-full px-5 py-1.5' : undefined}
            style={mine ? { background: 'var(--gold)' } : undefined}
          >
            {mine ? (
              <span className="text-sm font-bold tracking-[0.14em] text-black">
                {bidding ? 'À VOUS DE PARLER' : 'À VOUS DE JOUER'}
              </span>
            ) : (
              /*
                 Le tour d'un autre ne se dit plus ici : le halo de son siège le
                 désigne, et une pastille de plus au-dessus de la main entrait
                 en collision avec les cartes levées. Le texte reste, pour les
                 lecteurs d'écran — c'est le doublon visuel qui part, pas
                 l'information.
              */
              <span className="sr-only">Au tour de {player?.name ?? '…'}</span>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* La barre se remplit jusqu'à l'échéance du tour : le temps qui passe
          se perçoit du coin de l'oeil, sans quitter ses cartes des yeux. Pour
          le tour d'un autre, c'est le halo de son siège qui décroît — inutile
          de compter deux fois le même temps à deux endroits. */}
      {active && mine && (
        <TimerBar
          deadline={deadline}
          totalMs={turnDurationMs}
          accent="var(--gold)"
          width={210}
          label="Temps restant pour jouer"
        />
      )}
    </div>
  );
}
