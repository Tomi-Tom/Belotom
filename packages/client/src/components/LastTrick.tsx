import { useEffect, useRef, useState } from 'react';

import {
  suitOf,
  teamOf,
  type Card as CardId,
  type CompletedTrick,
  type PlayerInfo,
  type Seat,
  type Suit,
} from '@belotom/engine';

import { useFlightLanding } from '../anim/flight.js';
import { SPRING } from '../anim/tokens.js';
import { positionOf, type Position } from '../lib/layout.js';
import { Card } from './Card.js';

interface LastTrickProps {
  trick: CompletedTrick | null;
  mySeat: Seat;
  trump: Suit | null;
  players: readonly PlayerInfo[];
  width: number;
  dealKey: number;
  compact: boolean;
  /**
   * Le ticket de caisse du Bistrot : « Dernier pli » en tête, les quatre
   * cartes en rang dans l'ordre du tour, « ramassé par » au pied.
   */
  ticket?: boolean;
}

/**
 * Encart permanent du dernier pli terminé.
 *
 * C'est une surface persistante, pas une notification : on doit pouvoir y
 * revenir à tout moment pendant le pli suivant. Les cartes qui viennent d'être
 * ramassées y arrivent en vol depuis le tapis (`anim/flight.ts`).
 *
 * Elles y reprennent leurs positions de jeu — celle du voisin de gauche à
 * gauche, celle d'en face en haut — comme sur le tapis en miniature.
 *
 * Deux règles de tenue :
 * - **la place est réservée** dès le début de la donne : l'encart a la taille
 *   d'un pli, même vide. Il grandissait au premier pli et poussait la table ;
 * - **l'ancien pli reste** sous le nouveau tant que celui-ci est en vol.
 *   L'encart se vidait au départ du ramassage et l'on voyait « Ramassé par… »
 *   au-dessus d'un cadre vide.
 */
export function LastTrick({
  trick,
  mySeat,
  trump,
  players,
  width,
  dealKey,
  compact: bandeau,
  ticket = false,
}: LastTrickProps) {
  // Le ticket range les cartes comme le bandeau : en ligne.
  const compact = bandeau || ticket;
  // Le pli lisible (posé) et celui qui arrive (en vol).
  const [settled, setSettled] = useState<CompletedTrick | null>(trick);
  const landed = useRef(0);

  useEffect(() => {
    if (trick === null) {
      setSettled(null);
      return;
    }
    if (trick !== settled) {
      landed.current = 0;
      // Filet : si les cartes n'avaient pas de vol (reprise de partie), le
      // pli s'installe quand même.
      const timer = setTimeout(() => setSettled(trick), 900);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [trick, settled]);

  const incoming = trick !== null && trick !== settled ? trick : null;
  const shown = settled;

  const winnerName =
    shown === null ? null : (players.find((player) => player.seat === shown.winner)?.name ?? '—');
  const ally = shown !== null && teamOf(shown.winner) === teamOf(mySeat);

  // L'écartement est calibré sur l'index du coin haut-gauche : c'est lui qui
  // identifie la carte, il ne doit jamais passer sous une voisine.
  const reach = { x: width * 0.92, y: width * 0.86 };
  /*
   * Sur téléphone, l'encart est un bandeau : la croix y prenait trois hauteurs
   * de carte, ou des cartes de 35 px aux index illisibles. Les quatre cartes
   * s'y alignent dans l'ordre du tour de table — gauche, en face, droite,
   * soi — à la taille où leurs index se lisent.
   */
  const ROW: Record<Position, number> = { left: -1.5, top: -0.5, right: 0.5, bottom: 1.5 };
  const rowStep = width * 0.66;
  const box = compact
    ? { width: width + rowStep * 3, height: width * 1.42 }
    : { width: width + reach.x * 2, height: width * 1.42 + reach.y * 2 };

  const offsetFor = (position: Position): { x: number; y: number } => {
    if (compact) return { x: ROW[position] * rowStep, y: 0 };
    switch (position) {
      case 'bottom':
        return { x: 0, y: reach.y };
      case 'top':
        return { x: 0, y: -reach.y };
      case 'left':
        return { x: -reach.x, y: 0 };
      case 'right':
        return { x: reach.x, y: 0 };
    }
  };

  const cards = (pli: CompletedTrick, live: boolean) =>
    // La carte gagnante est écrite en dernier : l'ordre du DOM la pose
    // au-dessus des trois autres, sans z-index à elle.
    // En bandeau, c'est l'ordre de gauche à droite qui compte : chaque carte
    // recouvre la droite de sa voisine, jamais son index.
    [...pli.cards]
      .sort((a, b) =>
        compact
          ? ROW[positionOf(a.seat, mySeat)] - ROW[positionOf(b.seat, mySeat)]
          : Number(a.seat === pli.winner) - Number(b.seat === pli.winner),
      )
      .map((played) => {
        const won = played.seat === pli.winner;
        const offset = offsetFor(positionOf(played.seat, mySeat));
        const name = players.find((player) => player.seat === played.seat)?.name ?? '';
        return (
          <div key={played.card} className="absolute inset-0 grid place-items-center">
            <LastTrickCard
              flightKey={live ? `${dealKey}:${played.card}` : `posé:${played.card}`}
              card={played.card}
              width={width}
              trump={trump !== null && suitOf(played.card) === trump}
              animate={{ x: offset.x, y: offset.y }}
              onLand={
                live
                  ? () => {
                      landed.current += 1;
                      if (landed.current >= pli.cards.length) setSettled(pli);
                    }
                  : undefined
              }
              style={
                won
                  ? { boxShadow: '0 0 0 2px var(--gold), var(--shadow-card-lift)' }
                  : { opacity: 0.92 }
              }
            />
            {!live && (
              <span className="sr-only">
                {name} : {played.card}
                {won ? ' (ramasse le pli)' : ''}
              </span>
            )}
          </div>
        );
      });

  if (ticket) {
    return (
      <div className="ticket-ombre">
        <section className="ticket" aria-label="Dernier pli">
          <header className="ticket__entete">
            <h2>Dernier pli</h2>
            {shown && <span className="ticket__points">+{shown.points}</span>}
          </header>
          <div className="relative" style={box} data-last-trick-box>
            {shown === null && incoming === null && (
              <p className="ticket__vide absolute inset-0 grid place-items-center text-center">
                Aucun pli joué pour l’instant.
              </p>
            )}
            {shown && cards(shown, false)}
            {incoming && cards(incoming, true)}
          </div>
          <p className="ticket__pied">
            {shown && (
              <>
                ramassé par{' '}
                <strong style={{ color: ally ? '#8d6420' : '#b3302a' }}>{winnerName}</strong>
              </>
            )}
          </p>
        </section>
      </div>
    );
  }

  return (
    <section
      className={`glass rounded-2xl ${compact ? 'flex items-center gap-3 px-3 py-2' : 'p-3'}`}
      aria-label="Dernier pli"
    >
      <header
        className={
          compact ? 'flex shrink-0 flex-col' : 'mb-1 flex items-baseline justify-between gap-3'
        }
      >
        <h2 className="text-[11px] font-bold tracking-[0.09em]" style={{ color: 'var(--text-lo)' }}>
          DERNIER PLI
        </h2>
        {shown && (
          <span className="tnum text-[11px] font-bold" style={{ color: 'var(--gold)' }}>
            +{shown.points}
          </span>
        )}
        {compact && shown && (
          <p className="text-[11px]" style={{ color: 'var(--text-mid)' }}>
            Ramassé par{' '}
            <strong style={{ color: ally ? 'var(--color-us)' : 'var(--color-them)' }}>
              {winnerName}
            </strong>
          </p>
        )}
      </header>

      {/* La boîte a toujours la taille d'un pli : rien ne bouge autour
          quand le premier arrive. */}
      <div className="relative mx-auto" style={box} data-last-trick-box>
        {shown === null && incoming === null && (
          <p
            className="absolute inset-0 grid place-items-center px-2 text-center text-xs"
            style={{ color: 'var(--text-lo)' }}
          >
            Aucun pli joué pour l’instant.
          </p>
        )}
        {shown && cards(shown, false)}
        {incoming && cards(incoming, true)}
      </div>

      {!compact && (
        <p className="mt-1 h-4 text-center text-[11px]" style={{ color: 'var(--text-mid)' }}>
          {shown && (
            <>
              Ramassé par{' '}
              <strong style={{ color: ally ? 'var(--color-us)' : 'var(--color-them)' }}>
                {winnerName}
              </strong>
            </>
          )}
        </p>
      )}
    </section>
  );
}

/**
 * L'encart replié (paysage de téléphone) : les cartes ramassées volent
 * jusqu'au bouton « PLI » et s'y rangent, invisibles. Sans cible, elles
 * s'évaporaient sur place.
 */
export function LastTrickDrop({
  trick,
  dealKey,
  onLanded,
}: {
  trick: CompletedTrick | null;
  dealKey: number;
  onLanded: () => void;
}) {
  if (!trick) return null;
  return (
    <span className="pointer-events-none absolute inset-0 grid place-items-center opacity-0" aria-hidden>
      {trick.cards.map((played, index) => (
        <span key={played.card} className="absolute">
          <LastTrickCard
            flightKey={`${dealKey}:${played.card}`}
            card={played.card}
            width={18}
            trump={false}
            animate={{ x: 0, y: 0 }}
            onLand={index === trick.cards.length - 1 ? onLanded : undefined}
            style={{}}
          />
        </span>
      ))}
    </span>
  );
}

function LastTrickCard({
  flightKey,
  card,
  width,
  trump,
  animate,
  style,
  onLand,
}: {
  flightKey: string;
  card: CardId;
  width: number;
  trump: boolean;
  animate: { x: number; y: number };
  style: React.CSSProperties;
  onLand?: (() => void) | undefined;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useFlightLanding(ref, flightKey, { face: card, trump, transition: SPRING.collect, onLand });
  return (
    <Card ref={ref} card={card} width={width} trump={trump} initial={false} animate={animate} style={style} />
  );
}
