import { nextSeat, teamOf, type PlayerInfo, type RoomView, type DealView, type Seat } from '@belotom/engine';

import type { Anchor } from '../../anim/flight.js';
import { dealDelay } from '../../anim/tokens.js';
import { panDe } from '../../audio/bruitages.js';
import { suitColor, suitLabel, suitSymbol } from '../../lib/cards.js';
import { positionOf } from '../../lib/layout.js';
import { useStore } from '../../lib/store.js';
import { DealtBack } from '../SeatPanel.js';
import { TurnRing } from '../TurnRing.js';

const DOS = 22;

/**
 * Un joueur autour du tapis : sa plaque, son nom, ce qu'il est dans la donne,
 * et son jeu tenu derrière — juste de quoi voir les cartes en sortir.
 */
export function SiegePoche({
  seat,
  mySeat,
  player,
  deal,
  room,
  isTurn,
  dealKey,
  dealFrom,
  onTakeSeat,
}: {
  seat: Seat;
  mySeat: Seat;
  player: PlayerInfo | undefined;
  deal: DealView;
  room: RoomView;
  isTurn: boolean;
  dealKey: number;
  dealFrom: () => Anchor | null;
  onTakeSeat: (() => void) | undefined;
}) {
  const theme = useStore((state) => state.deckTheme);
  const position = positionOf(seat, mySeat);
  const allie = teamOf(seat) === teamOf(mySeat);
  const nom = player?.name ?? 'Place libre';
  const moi = position === 'bottom';
  const dos = moi ? 0 : Math.min(deal.handCounts[seat], 5);
  const ordre = (seat - nextSeat(deal.dealer) + 4) % 4;
  const preneur = deal.taker === seat && deal.trump;

  return (
    <div className={`siege-poche siege-poche--${position}`} data-tour={isTurn ? 'true' : undefined}>
      {!moi && (
        <div className="siege-poche__jeu" data-seat-hand={seat} aria-hidden="true">
          {Array.from({ length: dos }, (_, i) => (
            <DealtBack
              key={`${dealKey}:${i}`}
              flightKey={`${dealKey}:back:${seat}:${i}`}
              dealFrom={dealFrom}
              delay={dealDelay(ordre, i)}
              pan={panDe(seat, mySeat)}
              width={DOS}
              style={{ marginLeft: i > 0 ? -DOS * 0.62 : 0, rotate: (i - (dos - 1) / 2) * 7 }}
            />
          ))}
        </div>
      )}
      <div
        data-seat-anchor={seat}
        className="siege-poche__plaque seat-plaque"
        data-equipe={allie ? 'nous' : 'eux'}
        data-tour={isTurn ? 'true' : undefined}
        style={{ opacity: player?.connected === false ? 0.55 : 1 }}
      >
        {nom.slice(0, 1).toUpperCase()}
        {/* Mon temps à moi s'écoule dans la ligne d'action, sous mes yeux. */}
        {isTurn && !moi && (
          <TurnRing
            deadline={room.turnDeadline}
            totalMs={room.turnDurationMs}
            accent={allie ? 'var(--color-us)' : 'var(--color-them)'}
          />
        )}
      </div>
      <span className="siege-poche__nom seat-nom">{moi ? 'Vous' : nom}</span>
      <span className="siege-poche__jetons">
        {preneur && deal.trump && (
          <span className="seat-jeton seat-jeton--or">
            prend{' '}
            <span className="siege-poche__enseigne" style={{ color: suitColor(deal.trump, theme) }} aria-hidden="true">
              {suitSymbol(deal.trump)}
            </span>
            <span className="sr-only">atout {suitLabel(deal.trump)}</span>
          </span>
        )}
        {deal.beloteSeat === seat && <span className="seat-jeton seat-jeton--or">belote</span>}
        {deal.dealer === seat && !preneur && <span className="seat-jeton">donne</span>}
        {deal.phase === 'bidding' && seat === nextSeat(deal.dealer) && <span className="seat-jeton">parle en 1ᵉʳ</span>}
        {player?.standIn && <span className="siege-poche__alerte">remplacé</span>}
        {player?.connected === false && <span className="siege-poche__alerte">absent</span>}
      </span>
      <span className="sr-only">
        {allie ? 'de votre équipe' : 'de l’équipe adverse'}, {deal.handCounts[seat]} cartes en main
        {player?.isBot ? ', robot' : ''}
      </span>
      {onTakeSeat && (
        <button type="button" className="carton-bouton siege-poche__prendre" onClick={onTakeSeat}>
          Prendre cette place
        </button>
      )}
    </div>
  );
}
