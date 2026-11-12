import { motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import type { HTMLMotionProps } from 'motion/react';

import { teamOf, type PlayerInfo, type Seat, type Suit } from '@belotom/engine';

import { useFlightLanding, type Anchor } from '../anim/flight.js';
import { dealDelay, SPRING } from '../anim/tokens.js';
import { distribution, panDe } from '../audio/bruitages.js';
import { suitColor, suitLabel, suitSymbol } from '../lib/cards.js';
import type { Position } from '../lib/layout.js';
import { useStore } from '../lib/store.js';
import { CardBack } from './Card.js';
import { TurnRing, useRemainingRatio } from './TurnRing.js';

/**
 * Au-delà, la pile de dos ne se compte plus à l'oeil : c'est la pastille
 * numérique qui porte l'information, les dos ne sont plus que décoratifs.
 */
const MAX_VISIBLE_BACKS = 5;

/** Durée du halo de prise, accordée à l'animation `lampe-penche`. */
const FLASH_MS = 400;

/**
 * Où se trouve le centre du tapis, vu de chaque siège : le cône de lumière
 * s'ouvre de ce côté-là, comme une lampe penchée au-dessus de la table.
 */
const CONE: Record<Position, { x: string; y: string }> = {
  bottom: { x: '50%', y: '20%' },
  top: { x: '50%', y: '80%' },
  left: { x: '80%', y: '50%' },
  right: { x: '20%', y: '50%' },
};

interface SeatPanelProps {
  seat: Seat;
  mySeat: Seat;
  position: Position;
  player: PlayerInfo | undefined;
  cardCount: number;
  isTurn: boolean;
  isTaker: boolean;
  trump: Suit | null;
  backWidth: number;
  deadline: number | null;
  turnDurationMs: number;
  /** Rang du siège dans l'ordre de service, pour cadencer la distribution. */
  dealOrder: number;
  /** Change à chaque donne : fait repartir les dos depuis le paquet. */
  dealKey: number;
  /** Vrai pour le joueur qui distribue cette donne. */
  isDealer: boolean;
  /** Vrai pour le joueur qui ouvre le tour de parole. */
  firstSpeaker: boolean;
  beloteHere: boolean;
  /**
   * Ce siège peut être pris par celui qui regarde.
   *
   * Renseigné pour un spectateur devant une place tenue par un robot. C'est ce
   * qui permet de choisir *laquelle* : avec deux robots à table, prendre au
   * hasard revient à hériter d'une main sans avoir vu le tapis.
   */
  onTakeSeat?: (() => void) | undefined;
  /** D'où partent les cartes servies : le paquet, devant le donneur. */
  dealFrom?: (() => Anchor | null) | undefined;
  /**
   * Siège d'en face posé en ligne (le jeu à côté du joueur) plutôt qu'en
   * colonne. Sur un écran d'ordinateur, la hauteur est la place la plus chère
   * de la table : une rangée de moins en haut, c'est autant de rendu au pli.
   */
  row?: boolean;
  /** Fenêtre basse : l'avatar à gauche du nom, sur une seule hauteur. */
  tight?: boolean;
}

export function SeatPanel({
  seat,
  mySeat,
  position,
  player,
  cardCount,
  isTurn,
  isTaker,
  trump,
  backWidth,
  deadline,
  turnDurationMs,
  dealOrder,
  dealKey,
  isDealer,
  firstSpeaker,
  beloteHere,
  onTakeSeat,
  dealFrom,
  row = false,
  tight = false,
}: SeatPanelProps) {
  const theme = useStore((state) => state.deckTheme);

  /**
   * La lampe se penche sur celui qui prend : le siège du preneur reçoit un
   * halo de la couleur de son atout pendant 400 ms ; le jeton posé sonne depuis
   * le contrat (voir `audio/declencheurs`).
   * Le jeton PRENEUR disait déjà l'information ; ce geste dit *le moment*, qui
   * est ce qu'on rate en regardant ses cartes.
   */
  const [annonceEnCours, setAnnonceEnCours] = useState(false);
  const etaitPreneur = useRef(false);
  useEffect(() => {
    if (isTaker && trump && !etaitPreneur.current) {
      setAnnonceEnCours(true);
      const fin = window.setTimeout(() => setAnnonceEnCours(false), FLASH_MS);
      etaitPreneur.current = isTaker;
      return () => window.clearTimeout(fin);
    }
    etaitPreneur.current = isTaker;
    return undefined;
  }, [isTaker, trump]);

  const resteDuTour = useRemainingRatio(deadline, turnDurationMs);
  const ally = teamOf(seat) === teamOf(mySeat);
  const accent = ally ? 'var(--color-us)' : 'var(--color-them)';
  // Une pile verticale, sauf quand le siège est posé en ligne.
  const vertical = (position === 'left' || position === 'right') && !row;
  const initials = (player?.name ?? '··').slice(0, 2).toUpperCase();

  const badges = (
    <div className="flex flex-wrap items-center justify-center gap-1">
      {/* Le donneur explique tout le reste : d'où partent les cartes, qui parle
          en premier, qui entamera. Sans jeton, il fallait le deviner — c'est
          l'information la moins visible et la plus structurante de la donne. */}
      {isDealer && (
        <motion.span
          initial={{ scale: 0.5, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={SPRING.badge}
          className="rounded-full px-2 py-0.5 text-[11px] leading-none font-bold"
          style={{ background: 'var(--color-surface-1)', color: 'var(--text-hi)' }}
          title="Distribue cette donne"
        >
          DONNEUR
        </motion.span>
      )}
      {/* Qui parle en premier décide de tout l'ordre des enchères : le jeton
          évite d'avoir à retrouver le donneur pour le déduire. */}
      {firstSpeaker && (
        <motion.span
          initial={{ scale: 0.5, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={SPRING.badge}
          className="rounded-full px-2 py-0.5 text-[11px] leading-none font-bold"
          style={{ background: 'var(--color-surface-1)', color: 'var(--text-hi)' }}
          title="Ouvre le tour de parole"
        >
          1ᵉʳ
        </motion.span>
      )}
      {isTaker && trump && (
        <motion.span
          initial={{ scale: 0.5, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={SPRING.badge}
          className="flex items-center gap-1 rounded-full py-0.5 pr-1 pl-2 text-[11px] leading-none font-bold tracking-[0.04em]"
          style={{ background: 'var(--gold-soft)', color: 'var(--gold)' }}
        >
          PRENEUR
          {/* L'enseigne doit rester lisible : à 11 px, coeur et carreau se
              confondent, or c'est l'information la plus structurante. */}
          <span
            className="grid size-5 place-items-center rounded-full bg-white text-base leading-none"
            style={{ color: suitColor(trump, theme) }}
            title={`Atout ${suitLabel(trump)}`}
          >
            {suitSymbol(trump)}
          </span>
          <span className="sr-only">atout {suitLabel(trump)}</span>
        </motion.span>
      )}
      {beloteHere && (
        <span
          className="rounded-full px-1.5 py-0.5 text-[11px] leading-none font-bold"
          style={{ background: 'var(--gold-soft)', color: 'var(--gold)' }}
        >
          BELOTE
        </span>
      )}
      {player?.isBot === true &&
        (onTakeSeat ? (
          <button type="button" className="seat-take" onClick={onTakeSeat}>
            Prendre cette place
          </button>
        ) : (
          // `--text-lo` sur le feutre clair faisait 1,9:1 : illisible. Même
          // palette, un cran plus clair.
          <span className="text-[11px] font-semibold" style={{ color: 'var(--text-mid)' }}>
            robot
          </span>
        ))}
      {player?.standIn && (
        <span className="text-[11px] font-semibold" style={{ color: 'var(--color-error)' }}>
          déco · robot
        </span>
      )}
      {player?.connected === false && (
        <span className="text-[11px] font-semibold" style={{ color: 'var(--color-error)' }}>
          absent
        </span>
      )}
    </div>
  );

  const avatar = (
    <div
      data-seat-anchor={seat}
      className={`relative shrink-0 ${isTurn ? 'seat-avatar--turn' : ''}`}
      /* Le cône de lumière du siège actif : il pointe vers le centre du tapis,
         et son intensité décroît avec le temps restant — le même décompte que
         l'anneau, lu autrement. */
      style={
        isTurn
          ? ({
              '--seat-halo': String(0.3 + 0.7 * resteDuTour),
              '--seat-cone-x': CONE[position].x,
              '--seat-cone-y': CONE[position].y,
            } as React.CSSProperties)
          : undefined
      }
    >
      <div
        className="grid size-10 place-items-center rounded-full text-[13px] font-bold transition-transform"
        style={{
          background: isTurn ? accent : 'var(--color-surface-2)',
          boxShadow: isTurn ? `0 0 0 3px ${accent}` : `inset 0 0 0 2px ${accent}`,
          // Au tour actif, le fond prend la couleur d'equipe : les initiales
          // doivent repasser en sombre pour rester lisibles.
          color: isTurn ? 'var(--color-surface-1)' : accent,
          opacity: player?.connected === false ? 0.5 : 1,
          transform: isTurn ? 'scale(1.14)' : undefined,
        }}
      >
        {initials}
      </div>
      {isTurn && <TurnRing deadline={deadline} totalMs={turnDurationMs} accent={accent} />}
    </div>
  );

  const name = (
    <span
      className="block max-w-[9rem] truncate text-sm font-semibold"
      style={isTurn ? { color: accent } : undefined}
    >
      {player?.name ?? 'Place libre'}
    </span>
  );

  // Dans tous les cas l'avatar est centré sur la même verticale que la pile de
  // cartes : un nom long ne doit pas décaler le siège.
  const identity = (
    <div
      className={[
        tight
          ? 'mx-auto flex w-fit max-w-full flex-row items-center gap-2 rounded-2xl px-2 py-1 text-left'
          : 'mx-auto flex w-fit max-w-full flex-col items-center gap-1 rounded-2xl px-3 py-1.5 text-center',
        isTurn ? 'seat--turn' : '',
        annonceEnCours ? 'seat--announce' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      style={
        {
          ...(isTurn ? { '--seat-accent': accent } : {}),
          ...(annonceEnCours && trump ? { '--seat-flash': suitColor(trump, theme) } : {}),
        } as React.CSSProperties
      }
    >
      {avatar}
      {tight ? (
        <div className="flex flex-col items-start gap-0.5">
          {name}
          {badges}
        </div>
      ) : (
        <>
          {name}
          {badges}
        </>
      )}
    </div>
  );

  if (position === 'bottom') return identity;

  const visible = Math.min(cardCount, MAX_VISIBLE_BACKS);
  // Aucun z-index dans la pile : les dos sont des frères positionnés, l'ordre du
  // DOM suffit à poser chacun sur le précédent, et la pastille du nombre de
  // cartes, écrite après eux, passe au-dessus de tous.
  const backs = (
    <div className="relative">
      <div
        className={vertical ? 'flex flex-col items-center' : 'flex items-end'}
        data-seat-hand={seat}
        aria-hidden
      >
        {Array.from({ length: visible }).map((_, index) => {
          // Léger éventail : une pile parfaitement alignée ressemble à un bloc,
          // pas à une main tenue.
          const spread = (index - (visible - 1) / 2) * (vertical ? 1.8 : 3.4);
          return (
            // La clé porte le numéro de donne : à nombre de cartes égal d'une
            // donne à l'autre, les dos resteraient sinon en place et la table
            // n'aurait pas l'air d'être servie.
            <DealtBack
              key={`${dealKey}:${index}`}
              flightKey={`${dealKey}:back:${seat}:${index}`}
              dealFrom={dealFrom}
              delay={dealDelay(dealOrder, index)}
              pan={panDe(seat, mySeat)}
              width={backWidth}
              style={{
                marginTop: vertical && index > 0 ? -backWidth * 1.12 : 0,
                marginLeft: !vertical && index > 0 ? -backWidth * 0.6 : 0,
                rotate: spread,
              }}
            />
          );
        })}
      </div>
      {cardCount > 0 && (
        <span
          className="tnum absolute -right-1 -bottom-1 grid size-[22px] place-items-center rounded-full text-[12px] font-bold"
          style={{ background: 'var(--color-surface-1)', color: 'var(--text-hi)' }}
          aria-label={`${cardCount} cartes en main`}
        >
          {cardCount}
        </span>
      )}
    </div>
  );

  return (
    <div
      className={
        vertical
          ? 'flex w-full flex-col items-center gap-2'
          : row
            ? 'flex flex-row-reverse items-center gap-4'
            : 'flex flex-col-reverse items-center gap-2'
      }
    >
      {identity}
      {backs}
    </div>
  );
}

/**
 * Un dos servi : il naît à sa place dans la pile, caché, pendant que sa copie
 * vole depuis le paquet du donneur. Une carte ne devient jamais transparente
 * — elle arrive de quelque part.
 */
function DealtBack({
  flightKey,
  dealFrom,
  delay,
  pan,
  ...rest
}: HTMLMotionProps<'div'> & {
  flightKey: string;
  dealFrom: (() => Anchor | null) | undefined;
  delay: number;
  /** D'où vient le glissé de la carte servie. */
  pan: number;
  width: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useFlightLanding(ref, flightKey, {
    face: null,
    fallback: dealFrom,
    delay,
    transition: SPRING.deal,
    onTouch: () => distribution(pan),
  });
  return <CardBack ref={ref} {...rest} />;
}
