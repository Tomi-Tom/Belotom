import { suitOf, type Card as CardId, type GameView, type RoomView, type Suit } from '@belotom/engine';

import { cardArticle, cardName, suitColor, suitLabel, suitSymbol } from '../../lib/cards.js';
import { useStore } from '../../lib/store.js';
import { IconOeil } from '../Icons.js';
import { TimerBar } from '../TimerBar.js';

/**
 * La ligne d'action, juste au-dessus de la main : elle dit à qui c'est, et
 * porte le seul geste possible à cet instant. Sa hauteur ne change jamais : la
 * main ne bouge pas sous le pouce.
 */
export function ActionPoche({
  room,
  game,
  actif,
  monTour,
  encheresOuvertes,
  levee,
  couleur,
  apprend,
  onJouer,
  onParler,
}: {
  room: RoomView;
  game: GameView;
  /** Faux pendant une pause, une lecture de pli, une fin de donne. */
  actif: boolean;
  monTour: boolean;
  encheresOuvertes: boolean;
  levee: CardId | null;
  /** L'atout pointé au second tour. */
  couleur: Suit | null;
  /** Le joueur n'a encore jamais poussé de carte : on lui dit le geste. */
  apprend: boolean;
  onJouer: () => void;
  onParler: (action: 'take' | 'pass', suit?: Suit) => void;
}) {
  const theme = useStore((state) => state.deckTheme);
  const { deal } = game;
  const parle = room.players.find((player) => player.seat === deal.turn)?.name ?? '…';

  if (game.spectating) {
    return (
      <div className="action-poche">
        <p className="action-poche__dit">
          <IconOeil className="inline size-5 align-text-bottom" /> Vous regardez la partie
          {room.players.some((player) => player.isBot) ? ' : prenez la place d’un robot pour jouer.' : '.'}
        </p>
      </div>
    );
  }

  const temps = actif && monTour && (
    <TimerBar
      deadline={room.turnDeadline}
      totalMs={room.turnDurationMs}
      accent="var(--gold)"
      height={5}
      label="Temps restant pour jouer"
    />
  );

  if (deal.phase === 'bidding' && encheresOuvertes) {
    if (!monTour) {
      return (
        <div className="action-poche" aria-live="polite">
          <p className="action-poche__dit">
            <strong>{parle}</strong> réfléchit{deal.round === 2 ? ' (second tour)' : ''}…
          </p>
        </div>
      );
    }
    const atout = deal.round === 1 ? (deal.turnedCard ? suitOf(deal.turnedCard) : null) : couleur;
    return (
      <div
        className="action-poche"
        role="group"
        aria-label={`Enchères, ${deal.round === 1 ? 'premier' : 'second'} tour`}
      >
        <div className="action-poche__choix">
          <button type="button" className="carton-bouton action-poche__passer" disabled={!actif} onClick={() => onParler('pass')}>
            Passer
          </button>
          <button
            type="button"
            className="bouton-ocre action-poche__principal"
            disabled={!actif || atout === null}
            onClick={() => (deal.round === 1 ? onParler('take') : atout && onParler('take', atout))}
          >
            {atout === null ? (
              'Touchez un atout'
            ) : (
              <>
                Prendre
                <span className="action-poche__enseigne" style={{ color: suitColor(atout, theme) }} aria-hidden="true">
                  {suitSymbol(atout)}
                </span>
                <span className="sr-only"> à {suitLabel(atout)}</span>
              </>
            )}
          </button>
        </div>
        {temps}
      </div>
    );
  }

  return (
    <div className="action-poche" aria-live="polite">
      {actif && monTour && levee ? (
        <button type="button" className="bouton-ocre action-poche__principal" data-jouer onClick={onJouer}>
          Jouer {cardArticle(levee)}
          {cardName(levee).toLowerCase()}
        </button>
      ) : actif && monTour ? (
        <p className="action-poche__dit action-poche__dit--moi">
          <strong>À vous de jouer</strong>
          {apprend && <small>Poussez une carte sur le tapis</small>}
        </p>
      ) : actif ? (
        <p className="action-poche__dit">
          <strong>{parle}</strong> joue…
        </p>
      ) : null}
      {temps}
    </div>
  );
}
