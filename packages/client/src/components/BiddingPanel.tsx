import { motion } from 'motion/react';

import { suitOf, SUITS, type GameView, type PlayerInfo, type Suit } from '@belotom/engine';

import { DEAL_DURATION_MS, SPRING } from '../anim/tokens.js';
import { suitColor, suitLabel, suitSymbol } from '../lib/cards.js';
import { useStore } from '../lib/store.js';
import { Card, CardBack } from './Card.js';

interface BiddingPanelProps {
  game: GameView;
  players: readonly PlayerInfo[];
  /** Largeur de la carte retournée présentée dans le panneau. */
  cardWidth: number;
  /** En petit écran, le panneau s'empile au lieu de s'étaler. */
  compact: boolean;
  onBid: (action: 'take' | 'pass', suit?: Suit) => void;
  /**
   * Signale la couleur que le joueur envisage, pour que sa main la lui montre.
   * Au premier tour c'est celle de la carte retournee ; au second, celle qu'il
   * pointe. `null` remet la main a plat.
   */
  onPreviewSuit?: (suit: Suit | null) => void;
  busy: boolean;
}

/**
 * Panneau d'enchères, au centre du tapis.
 *
 * C'est la seule décision de la manche, et elle se prend en regardant deux
 * choses : la carte retournée et sa propre main. Le panneau accueille donc le
 * talon et la retourne — inutile de les laisser derrière lui — et occupe le
 * centre sans jamais descendre sur la main, qu'il faut pouvoir consulter en
 * même temps.
 */
export function BiddingPanel({
  game,
  players,
  cardWidth,
  compact,
  onBid,
  onPreviewSuit,
  busy,
}: BiddingPanelProps) {
  const theme = useStore((state) => state.deckTheme);
  const { deal } = game;
  const myTurn = deal.turn === game.seat;
  const speaker = players.find((player) => player.seat === deal.turn)?.name ?? '…';
  const turnedSuit = deal.turnedCard ? suitOf(deal.turnedCard) : null;

  return (
    <motion.div
      initial={{ y: 20, opacity: 0, scale: 0.96 }}
      animate={{ y: 0, opacity: 1, scale: 1 }}
      exit={{ y: 12, opacity: 0, scale: 0.98 }}
      transition={SPRING.spotlight}
      // Talon à gauche, décision à droite : côte à côte, le panneau reste bas
      // et ne vient jamais recouvrir le joueur d'en face.
      className={`glass flex items-center rounded-3xl ${
        compact ? 'flex-col gap-3 px-5 py-4' : 'gap-6 px-7 py-5'
      }`}
      style={{ boxShadow: '0 0 0 1px var(--gold), 0 30px 70px -24px rgb(0 0 0 / 0.75)' }}
    >
      {/* Le talon et la carte proposée : ce sur quoi porte la décision. */}
      <div className="flex shrink-0 items-center gap-3">
        <div className="relative">
          <CardBack width={cardWidth * 0.92} style={{ rotate: -5 }} />
          <CardBack
            width={cardWidth * 0.92}
            className="absolute inset-0"
            style={{ rotate: 4, x: 3, y: 2 }}
          />
        </div>
        {deal.turnedCard && (
          <motion.div
            initial={{ rotateY: 180, opacity: 0 }}
            animate={{ rotateY: 0, opacity: 1 }}
            transition={{
              duration: 0.42,
              delay: DEAL_DURATION_MS / 1000,
              ease: [0.22, 1, 0.36, 1],
            }}
            style={{ transformStyle: 'preserve-3d' }}
          >
            <Card card={deal.turnedCard} width={cardWidth} />
          </motion.div>
        )}
      </div>

      <div className="flex flex-col items-center gap-3">
        <span className="text-[12px] font-bold tracking-[0.14em]" style={{ color: 'var(--gold)' }}>
          ENCHÈRES · {deal.round === 1 ? 'PREMIER TOUR' : 'SECOND TOUR'}
        </span>

        {!myTurn && (
          <p className="text-base" style={{ color: 'var(--text-mid)' }}>
            <strong style={{ color: 'var(--text-hi)' }}>{speaker}</strong> réfléchit…
          </p>
        )}

        {myTurn && deal.round === 1 && turnedSuit && (
          <>
            <p className="text-lg" style={{ color: 'var(--text-mid)' }}>
              Prendre à <strong style={{ color: 'var(--text-hi)' }}>{suitLabel(turnedSuit)}</strong> ?
            </p>
            <div className="flex items-center gap-3">
              <button
                type="button"
                disabled={busy}
                onClick={() => onBid('pass')}
                className="rounded-2xl px-7 py-3 text-base font-semibold transition hover:brightness-125 disabled:opacity-50"
                style={{ background: 'var(--color-surface-3)' }}
              >
                Passer
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => onBid('take')}
                className="flex items-center gap-2 rounded-2xl px-8 py-3 text-base font-bold text-black transition hover:brightness-110 disabled:opacity-50"
                style={{ background: 'var(--gold)' }}
              >
                Prendre
                <span
                  className="grid size-8 place-items-center rounded-lg bg-white text-2xl leading-none"
                  style={{ color: suitColor(turnedSuit, theme) }}
                >
                  {suitSymbol(turnedSuit)}
                </span>
              </button>
            </div>
          </>
        )}

        {myTurn && deal.round === 2 && (
          <>
            <p className="text-lg" style={{ color: 'var(--text-mid)' }}>
              Choisissez un atout
            </p>
            {/*
              Le second tour est la décision la plus lourde de la donne : on
              s'engage sur une couleur qu'on a choisie, sans filet. Les symboles
              étaient de la taille d'une icône de barre d'outils, à côté d'un
              bouton « Passer » qui pesait autant. Ils occupent maintenant la
              place de ce qu'ils décident, et portent leur nom : à cet
              instant-là, personne ne doit avoir à deviner ce que veut dire un
              petit trèfle noir vu de loin.
            */}
            <div className="flex flex-wrap items-stretch justify-center gap-2 sm:gap-3">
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
                  className="suit-pick"
                  style={{ color: suitColor(suit, theme) }}
                >
                  <span className="suit-pick-glyph" aria-hidden="true">
                    {suitSymbol(suit)}
                  </span>
                  <span className="suit-pick-name">{suitLabel(suit)}</span>
                  <span className="sr-only">Prendre à {suitLabel(suit)}</span>
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => onBid('pass')}
              className="rounded-2xl px-7 py-2.5 text-base font-semibold transition hover:brightness-125 disabled:opacity-50"
              style={{ background: 'var(--color-surface-3)' }}
            >
              Passer
            </button>
          </>
        )}
      </div>
    </motion.div>
  );
}
