import { motion } from 'motion/react';

import { teamOf, type GameView, type RoomView } from '@belotom/engine';

import { SPRING } from '../anim/tokens.js';
import { suitColor, suitLabel, suitSymbol } from '../lib/cards.js';
import { useStore } from '../lib/store.js';

interface HudProps {
  room: RoomView;
  game: GameView;
  compact: boolean;
  onLeave: () => void;
  onAway: () => void;
}

export function Hud({ room, game, compact, onLeave, onAway }: HudProps) {
  const theme = useStore((state) => state.deckTheme);
  const setTheme = useStore((state) => state.setDeckTheme);
  const pushNotice = useStore((state) => state.pushNotice);
  const myTeam = teamOf(game.seat);
  const them = (1 - myTeam) as 0 | 1;
  const taker = room.players.find((player) => player.seat === game.deal.taker);
  const playing = game.deal.phase === 'playing';

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(`${location.origin}/#/t/${room.code}`);
      pushNotice('Lien de la table copié');
    } catch {
      pushNotice(`Copie impossible, le code est ${room.code}`, 'error');
    }
  };

  const tableButton = (
    <button
      type="button"
      onClick={copyLink}
      className="glass rounded-xl px-2.5 py-2 text-left transition hover:brightness-125"
      title="Copier le lien d’invitation"
    >
      <span className="block text-[11px] font-semibold" style={{ color: 'var(--text-lo)' }}>
        TABLE
      </span>
      <span className="tnum text-sm font-bold tracking-[0.14em]">{room.code}</span>
    </button>
  );

  // L'avancement reste visible sur tous les formats : sans lui, on ne sait
  // plus où l'on en est dans la manche ni jusqu'où l'on joue.
  const progress = (
    <p className="text-[12px] leading-tight" style={{ color: 'var(--text-mid)' }}>
      Donne {game.dealNumber}
      {playing && ` · pli ${Math.min(game.deal.trickNumber, 8)}/8`}
      <span className={compact ? '' : 'block'} style={{ color: 'var(--text-lo)' }}>
        {compact ? ' · ' : ''}
        jusqu’à {game.options.targetScore}
        {game.options.forcedJack ? ' · valet forcé' : ''}
      </span>
    </p>
  );

  const scores = (
    <div className="glass flex items-stretch overflow-hidden rounded-xl">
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
  );

  // Le rappel du contrat est encore plus utile en petit écran, où le badge
  // posé près du preneur est minuscule : on le garde partout.
  const contract = taker && game.deal.trump && (
    <div className="glass flex items-center gap-2 rounded-xl px-2.5 py-1.5">
      <span className="text-[11px] font-semibold" style={{ color: 'var(--text-lo)' }}>
        PREND
      </span>
      <span className="max-w-[7rem] truncate text-xs font-semibold">{taker.name}</span>
      <span
        className="grid size-7 place-items-center rounded-md bg-white text-lg leading-none"
        style={{ color: suitColor(game.deal.trump, theme) }}
        title={`Atout ${suitLabel(game.deal.trump)}`}
      >
        {suitSymbol(game.deal.trump)}
      </span>
      <span className="sr-only">prend à {suitLabel(game.deal.trump)}</span>
    </div>
  );

  const buttons = (
    <div className="flex items-center gap-2">
      {game.status === 'playing' && !room.pausedBy && (
        <button
          type="button"
          onClick={onAway}
          className="glass grid size-11 place-items-center rounded-xl text-base transition hover:brightness-125"
          title="M’absenter — la table vous attend au lieu de jouer à votre place"
        >
          <span aria-hidden>⏸</span>
          <span className="sr-only">M’absenter</span>
        </button>
      )}
      <button
        type="button"
        onClick={() => setTheme(theme === 'classic' ? 'four' : 'classic')}
        className="glass grid size-11 place-items-center rounded-xl transition hover:brightness-125"
        title={theme === 'classic' ? 'Passer au jeu quatre couleurs' : 'Revenir au jeu classique'}
      >
        <ThemeGlyph theme={theme} />
        <span className="sr-only">Changer le jeu de cartes</span>
      </button>
      <button
        type="button"
        onClick={onLeave}
        className="glass grid size-11 place-items-center rounded-xl text-base transition hover:brightness-125"
        title="Quitter la table"
      >
        <span aria-hidden>⏻</span>
        <span className="sr-only">Quitter la table</span>
      </button>
    </div>
  );

  // En petit écran, tout tenir sur une ligne écrase les libellés : on empile.
  if (compact) {
    return (
      <header className="flex flex-col gap-1.5 px-2 pt-2">
        <div className="flex items-center justify-between gap-2">
          {tableButton}
          {scores}
          {buttons}
        </div>
        <div className="flex items-center justify-between gap-2">
          {progress}
          {contract}
        </div>
      </header>
    );
  }

  return (
    <header
      className="grid items-center gap-2 px-3 py-2"
      style={{ gridTemplateColumns: '1fr auto 1fr' }}
    >
      <div className="flex min-w-0 items-center gap-2">
        {tableButton}
        {progress}
      </div>
      {scores}
      <div className="flex items-center justify-end gap-2">
        {contract}
        {buttons}
      </div>
    </header>
  );
}

/** Quatre pastilles : dit ce que fait le bouton sans emprunter une enseigne. */
function ThemeGlyph({ theme }: { theme: 'classic' | 'four' }) {
  const colors =
    theme === 'four'
      ? ['var(--color-suit-black)', 'var(--color-suit-red)', 'var(--color-suit-blue)', 'var(--color-suit-green)']
      : ['var(--color-suit-black)', 'var(--color-suit-red)', 'var(--color-suit-red)', 'var(--color-suit-black)'];
  return (
    <span className="grid grid-cols-2 gap-0.5" aria-hidden>
      {colors.map((color, index) => (
        <span key={index} className="size-2 rounded-[2px]" style={{ background: color }} />
      ))}
    </span>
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
    <div className="px-3.5 py-1 text-center">
      <span className="block text-[11px] font-bold tracking-[0.1em]" style={{ color: accent }}>
        {label.toUpperCase()}
      </span>
      <motion.span
        key={value}
        initial={{ scale: 1.25 }}
        animate={{ scale: 1 }}
        transition={SPRING.score}
        className="tnum block text-[28px] leading-none font-bold"
      >
        {value}
      </motion.span>
      <span className="block text-[12px]" style={{ color: 'var(--text-mid)' }}>
        donne <span className="tnum">+{deal}</span>
      </span>
    </div>
  );
}
