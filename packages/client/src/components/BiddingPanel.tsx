import { motion } from 'motion/react';

import { suitOf, SUITS, type GameView, type PlayerInfo, type Suit } from '@belotom/engine';

import { suitColor, suitLabel, suitSymbol } from '../lib/cards.js';
import { useStore } from '../lib/store.js';

interface BiddingPanelProps {
  game: GameView;
  players: readonly PlayerInfo[];
  onBid: (action: 'take' | 'pass', suit?: Suit) => void;
  /**
   * Signale la couleur que le joueur envisage, pour que sa main la lui montre.
   * Au premier tour c'est celle de la carte retournee ; au second, celle qu'il
   * pointe. `null` remet la main a plat.
   */
  onPreviewSuit?: (suit: Suit | null) => void;
  busy: boolean;
}

export function BiddingPanel({ game, players, onBid, onPreviewSuit, busy }: BiddingPanelProps) {
  const theme = useStore((state) => state.deckTheme);
  const { deal } = game;
  const myTurn = deal.turn === game.seat;
  const speaker = players.find((player) => player.seat === deal.turn)?.name ?? '…';
  const turnedSuit = deal.turnedCard ? suitOf(deal.turnedCard) : null;

  return (
    // Une seule ligne : le panneau vit au bas du tapis, sous la carte
    // retournée, et empiler les libellés le ferait grimper jusqu'à elle.
    <motion.div
      initial={{ y: 24, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: 16, opacity: 0 }}
      className="glass flex flex-wrap items-center justify-center gap-x-4 gap-y-2 rounded-2xl px-5 py-3"
    >
      <span className="text-[11px] font-bold tracking-[0.09em]" style={{ color: 'var(--text-lo)' }}>
        ENCHÈRES · {deal.round === 1 ? '1ᵉʳ TOUR' : '2ᵉ TOUR'}
      </span>

      {!myTurn && (
        <span className="text-sm" style={{ color: 'var(--text-mid)' }}>
          <strong style={{ color: 'var(--text-hi)' }}>{speaker}</strong> réfléchit…
        </span>
      )}

      {myTurn && deal.round === 1 && turnedSuit && (
        <div className="flex items-center gap-2">
          <span className="text-sm" style={{ color: 'var(--text-mid)' }}>
            Prendre à <strong style={{ color: 'var(--text-hi)' }}>{suitLabel(turnedSuit)}</strong> ?
          </span>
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
            className="flex items-center gap-1.5 rounded-xl px-5 py-2 text-sm font-bold text-black transition hover:brightness-110 disabled:opacity-50"
            style={{ background: 'var(--gold)' }}
          >
            Prendre
            <span
              className="grid size-6 place-items-center rounded-md bg-white text-lg leading-none"
              style={{ color: suitColor(turnedSuit, theme) }}
            >
              {suitSymbol(turnedSuit)}
            </span>
          </button>
        </div>
      )}

      {myTurn && deal.round === 2 && (
        <div className="flex items-center gap-2">
          <span className="text-sm" style={{ color: 'var(--text-mid)' }}>
            Choisir un atout
          </span>
          {SUITS.filter((suit) => suit !== turnedSuit).map((suit) => (
            <button
              key={suit}
              type="button"
              disabled={busy}
              onClick={() => onBid('take', suit)}
              onMouseEnter={() => onPreviewSuit?.(suit)}
              onMouseLeave={() => onPreviewSuit?.(null)}
              onFocus={() => onPreviewSuit?.(suit)}
              onBlur={() => onPreviewSuit?.(null)}
              title={`Prendre à ${suitLabel(suit)}`}
              className="grid size-12 place-items-center rounded-xl bg-white text-3xl leading-none transition hover:scale-105 disabled:opacity-50"
              style={{ color: suitColor(suit, theme) }}
            >
              {suitSymbol(suit)}
              <span className="sr-only">Prendre à {suitLabel(suit)}</span>
            </button>
          ))}
          <button
            type="button"
            disabled={busy}
            onClick={() => onBid('pass')}
            className="rounded-xl px-4 py-2 text-sm font-semibold transition hover:brightness-125 disabled:opacity-50"
            style={{ background: 'var(--color-surface-3)' }}
          >
            Passer
          </button>
        </div>
      )}
    </motion.div>
  );
}
