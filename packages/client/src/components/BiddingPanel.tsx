import { motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';

import { suitOf, SUITS, type GameView, type PlayerInfo, type Suit } from '@belotom/engine';

import { useLiveSource } from '../anim/flight.js';
import { SPRING } from '../anim/tokens.js';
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
  /**
   * Pointeur sans survol.
   *
   * L'aperçu de l'atout envisagé n'existait qu'au survol : sur un téléphone, la
   * moitié la plus utile du second tour d'enchères était purement et simplement
   * absente — on choisissait sa couleur sans voir ce qu'elle ferait de sa main.
   * Au doigt, le premier appui montre, le second engage. C'est aussi le bon
   * garde-fou : c'est la décision la plus lourde de la donne, et elle partait
   * jusqu'ici au premier contact.
   */
  coarse: boolean;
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
  coarse,
  busy,
}: BiddingPanelProps) {
  const theme = useStore((state) => state.deckTheme);
  const dealKey = useStore((state) => state.dealKey);
  const { deal } = game;
  // La retourne part chez le preneur à la prise : elle s'annonce comme point
  // de départ, et c'est sa copie qui vole pendant que le panneau s'efface.
  const turnUpRef = useRef<HTMLDivElement>(null);
  useLiveSource(turnUpRef, deal.turnedCard ? `${dealKey}:${deal.turnedCard}` : null);
  const myTurn = deal.turn === game.seat;
  const speaker = players.find((player) => player.seat === deal.turn)?.name ?? '…';
  const turnedSuit = deal.turnedCard ? suitOf(deal.turnedCard) : null;

  /** La couleur montrée au doigt, en attente de son second appui. */
  const [armed, setArmed] = useState<Suit | null>(null);

  // Le tour qui change remet l'aperçu à plat : une couleur restée armée ferait
  // prendre au premier appui du tour suivant.
  useEffect(() => {
    setArmed(null);
    onPreviewSuit?.(null);
    // `onPreviewSuit` est recréé à chaque rendu de la table : le suivre ici
    // relancerait l'effet en boucle et effacerait l'aperçu aussitôt posé.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deal.turn, deal.round]);

  const pickSuit = (suit: Suit) => {
    if (!coarse) {
      onBid('take', suit);
      return;
    }
    if (armed === suit) {
      setArmed(null);
      onBid('take', suit);
      return;
    }
    setArmed(suit);
    onPreviewSuit?.(suit);
  };

  return (
    <motion.div
      initial={{ y: 20, opacity: 0, scale: 0.96 }}
      animate={{ y: 0, opacity: 1, scale: 1 }}
      exit={{ y: 12, opacity: 0, scale: 0.98 }}
      transition={SPRING.spotlight}
      // Talon à gauche, décision à droite : côte à côte, le panneau reste bas
      // et ne vient jamais recouvrir le joueur d'en face.
      // `max-h-full` plus le défilement interne : si la décision ne tient pas
      // dans la hauteur restante — paysage de téléphone, gros texte système —
      // elle défile dans son propre cadre plutôt que de laisser « Passer »
      // hors de l'écran, invisible et introuvable.
      className={`glass flex max-h-full max-w-full items-center overflow-y-auto rounded-3xl ${
        compact ? 'flex-col gap-2.5 px-4 py-3.5' : 'gap-6 px-7 py-5'
      }`}
      style={{ boxShadow: '0 0 0 1px var(--gold), 0 30px 70px -24px rgb(0 0 0 / 0.75)' }}
    >
      {/*
        Le talon et la carte proposée : ce sur quoi porte la décision.

        Au second tour, sur téléphone, ils disparaissent. La carte retournée a
        été refusée par les quatre joueurs : elle ne décide plus de rien, sa
        couleur est simplement absente des trois tuiles. Elle coûtait quatre-
        vingt-dix pixels de hauteur, et c'est exactement ce qui manquait pour
        que « Passer » reste dans l'écran.
      */}
      <div
        className={`shrink-0 items-center gap-3 ${
          compact && deal.round === 2 ? 'hidden' : 'flex'
        }`}
      >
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
            ref={turnUpRef}
            initial={{ rotateY: 180, opacity: 0 }}
            animate={{ rotateY: 0, opacity: 1 }}
            // Le panneau n'ouvre qu'une fois la donne servie : la retourne se
            // dévoile aussitôt, et la question ne vient qu'après elle.
            transition={{ duration: 0.42, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
            // Un vrai retournement : sans perspective, la carte ne faisait que
            // s'écraser en largeur.
            style={{ transformStyle: 'preserve-3d', transformPerspective: 700 }}
          >
            <Card card={deal.turnedCard} width={cardWidth} />
          </motion.div>
        )}
      </div>

      <motion.div
        className="flex flex-col items-center gap-3"
        initial={deal.turnedCard ? { opacity: 0, y: 6 } : false}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, delay: deal.turnedCard ? 0.5 : 0, ease: 'easeOut' }}
      >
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
              {coarse && armed !== null ? 'Confirmez votre atout' : 'Choisissez un atout'}
            </p>
            {coarse && (
              <p className="-mt-2 text-[11px]" style={{ color: 'var(--text-lo)' }}>
                {armed === null
                  ? 'Touchez une couleur : votre main se remet dans cet ordre.'
                  : 'Touchez à nouveau pour prendre, une autre couleur pour la voir.'}
              </p>
            )}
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
                  onClick={() => pickSuit(suit)}
                  onMouseEnter={coarse ? undefined : () => onPreviewSuit?.(suit)}
                  onMouseLeave={coarse ? undefined : () => onPreviewSuit?.(null)}
                  onFocus={coarse ? undefined : () => onPreviewSuit?.(suit)}
                  onBlur={coarse ? undefined : () => onPreviewSuit?.(null)}
                  title={`Prendre à ${suitLabel(suit)}`}
                  className={`suit-pick${armed === suit ? ' suit-pick--armed' : ''}`}
                  style={{ color: suitColor(suit, theme) }}
                >
                  <span className="suit-pick-glyph" aria-hidden="true">
                    {suitSymbol(suit)}
                  </span>
                  <span className="suit-pick-name">
                    {armed === suit ? 'Confirmer' : suitLabel(suit)}
                  </span>
                  <span className="sr-only">
                    {armed === suit
                      ? `Confirmer : prendre à ${suitLabel(suit)}`
                      : `Prendre à ${suitLabel(suit)}`}
                  </span>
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
      </motion.div>
    </motion.div>
  );
}
