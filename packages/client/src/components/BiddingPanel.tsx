import { motion } from 'motion/react';

import { suitOf, SUITS, type GameView, type PlayerInfo, type Suit } from '@belotom/engine';

import { suitColor, suitLabel, suitSymbol } from '../lib/cards.js';
import { useStore } from '../lib/store.js';

interface BiddingPanelProps {
  game: GameView;
  players: readonly PlayerInfo[];
  onBid: (action: 'take' | 'pass', suit?: Suit) => void;
  busy: boolean;
}

export function BiddingPanel({ game, players, onBid, busy }: BiddingPanelProps) {
  const theme = useStore((state) => state.deckTheme);
  const { deal } = game;
  const myTurn = deal.turn === game.seat;
  const speaker = players.find((player) => player.seat === deal.turn)?.name ?? '…';
  const turnedSuit = deal.turnedCard ? suitOf(deal.turnedCard) : null;

  return (
    <motion.div
      initial={{ y: 24, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: 16, opacity: 0 }}
      className="glass flex flex-col items-center gap-3 rounded-2xl px-5 py-4"
    >
      <p className="text-[11px] font-bold tracking-[0.09em]" style={{ color: 'var(--text-lo)' }}>
        ENCHÈRES — {deal.round === 1 ? 'PREMIER TOUR' : 'SECOND TOUR'}
      </p>

      {!myTurn && (
        <p className="text-sm" style={{ color: 'var(--text-mid)' }}>
          <strong style={{ color: 'var(--text-hi)' }}>{speaker}</strong> réfléchit…
        </p>
      )}

      {myTurn && deal.round === 1 && turnedSuit && (
        <>
          <p className="text-sm" style={{ color: 'var(--text-mid)' }}>
            Prendre à{' '}
            <strong style={{ color: 'var(--text-hi)' }}>{suitLabel(turnedSuit)}</strong> ?
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => onBid('pass')}
              className="rounded-xl px-4 py-2 text-sm font-semibold transition hover:brightness-125 disabled:opacity-50"
              style={{ background: 'var(--color-surface-3)' }}
            >
              Passer
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => onBid('take')}
              className="rounded-xl px-5 py-2 text-sm font-bold text-black transition hover:brightness-110 disabled:opacity-50"
              style={{ background: 'var(--gold)' }}
            >
              Prendre {suitSymbol(turnedSuit)}
            </button>
          </div>
        </>
      )}

      {myTurn && deal.round === 2 && (
        <>
          <p className="text-sm" style={{ color: 'var(--text-mid)' }}>
            Choisissez un atout, ou passez.
          </p>
          <div className="flex gap-2">
            {SUITS.filter((suit) => suit !== turnedSuit).map((suit) => (
              <button
                key={suit}
                type="button"
                disabled={busy}
                onClick={() => onBid('take', suit)}
                title={suitLabel(suit)}
                className="grid size-12 place-items-center rounded-xl bg-white text-2xl leading-none transition hover:scale-105 disabled:opacity-50"
                style={{ color: suitColor(suit, theme) }}
              >
                {suitSymbol(suit)}
                <span className="sr-only">Prendre à {suitLabel(suit)}</span>
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => onBid('pass')}
            className="rounded-xl px-4 py-1.5 text-sm font-semibold transition hover:brightness-125 disabled:opacity-50"
            style={{ background: 'var(--color-surface-3)' }}
          >
            Passer
          </button>
        </>
      )}
    </motion.div>
  );
}
