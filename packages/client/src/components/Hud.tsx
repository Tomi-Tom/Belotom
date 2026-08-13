import { motion } from 'motion/react';

import { teamOf, type GameView, type RoomView } from '@belotom/engine';

import { suitColor, suitLabel, suitSymbol } from '../lib/cards.js';
import { useStore } from '../lib/store.js';

interface HudProps {
  room: RoomView;
  game: GameView;
  compact: boolean;
  onLeave: () => void;
}

export function Hud({ room, game, compact, onLeave }: HudProps) {
  const theme = useStore((state) => state.deckTheme);
  const setTheme = useStore((state) => state.setDeckTheme);
  const pushNotice = useStore((state) => state.pushNotice);
  const myTeam = teamOf(game.seat);
  const them = (1 - myTeam) as 0 | 1;
  const taker = room.players.find((player) => player.seat === game.deal.taker);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(`${location.origin}/#/t/${room.code}`);
      pushNotice('Lien de la table copié');
    } catch {
      pushNotice('Copie impossible, le code est ' + room.code, 'error');
    }
  };

  return (
    <header className="flex items-center justify-between gap-3 px-3 py-2">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={copyLink}
          className="glass rounded-xl px-2.5 py-1.5 text-left transition hover:brightness-125"
          title="Copier le lien d’invitation"
        >
          <span className="block text-[9px] font-bold tracking-[0.12em]" style={{ color: 'var(--text-lo)' }}>
            TABLE
          </span>
          <span className="tnum text-sm font-bold tracking-[0.14em]">{room.code}</span>
        </button>
        {!compact && (
          <span className="text-[11px]" style={{ color: 'var(--text-lo)' }}>
            Donne {game.dealNumber} · objectif {game.options.targetScore}
            {game.options.forcedJack ? ' · valet forcé' : ''}
          </span>
        )}
      </div>

      <div className="glass flex items-stretch gap-0 overflow-hidden rounded-xl">
        <ScoreCell
          label="Nous"
          value={game.scores[myTeam]}
          deal={game.deal.points[myTeam]}
          accent="var(--color-us)"
        />
        <div className="w-px" style={{ background: 'var(--border-subtle)' }} />
        <ScoreCell
          label="Eux"
          value={game.scores[them]}
          deal={game.deal.points[them]}
          accent="var(--color-them)"
        />
      </div>

      <div className="flex items-center gap-2">
        {taker && game.deal.trump && !compact && (
          <div className="glass flex items-center gap-2 rounded-xl px-2.5 py-1.5">
            <span className="text-[9px] font-bold tracking-[0.12em]" style={{ color: 'var(--text-lo)' }}>
              PREND
            </span>
            <span className="max-w-[7rem] truncate text-xs font-semibold">{taker.name}</span>
            <span
              className="grid size-6 place-items-center rounded-md bg-white text-sm leading-none"
              style={{ color: suitColor(game.deal.trump, theme) }}
              title={`Atout ${suitLabel(game.deal.trump)}`}
            >
              {suitSymbol(game.deal.trump)}
            </span>
          </div>
        )}
        <button
          type="button"
          onClick={() => setTheme(theme === 'classic' ? 'four' : 'classic')}
          className="glass grid size-9 place-items-center rounded-xl text-sm transition hover:brightness-125"
          title={theme === 'classic' ? 'Passer au jeu quatre couleurs' : 'Revenir au jeu classique'}
        >
          <span aria-hidden style={{ color: theme === 'four' ? 'var(--color-suit-blue)' : 'inherit' }}>
            ♦
          </span>
          <span className="sr-only">Changer le jeu de cartes</span>
        </button>
        <button
          type="button"
          onClick={onLeave}
          className="glass grid size-9 place-items-center rounded-xl text-sm transition hover:brightness-125"
          title="Quitter la table"
        >
          <span aria-hidden>⏻</span>
          <span className="sr-only">Quitter la table</span>
        </button>
      </div>
    </header>
  );
}

function ScoreCell({
  label,
  value,
  deal,
  accent,
}: {
  label: string;
  value: number;
  deal: number;
  accent: string;
}) {
  return (
    <div className="px-3 py-1.5 text-center">
      <span className="block text-[9px] font-bold tracking-[0.12em]" style={{ color: accent }}>
        {label.toUpperCase()}
      </span>
      <motion.span
        key={value}
        initial={{ scale: 1.25 }}
        animate={{ scale: 1 }}
        transition={{ type: 'spring', stiffness: 500, damping: 24 }}
        className="tnum block text-xl leading-none font-bold"
      >
        {value}
      </motion.span>
      <span className="tnum block text-[10px]" style={{ color: 'var(--text-lo)' }}>
        +{deal}
      </span>
    </div>
  );
}
