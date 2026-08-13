import { motion, type HTMLMotionProps } from 'motion/react';

import { suitOf, type Card as CardId } from '@belotom/engine';

import { cardArticle, cardImage, cardName, rankLabel, suitColor, suitSymbol } from '../lib/cards.js';
import { useStore } from '../lib/store.js';

interface CardProps extends Omit<HTMLMotionProps<'div'>, 'children' | 'onSelect'> {
  card: CardId;
  width: number;
  /** Marque la carte comme atout : liseré doré. */
  trump?: boolean;
  /** Carte non jouable pendant son tour : désaturée. */
  muted?: boolean;
  /**
   * Carte réellement jouable maintenant. Hors de son tour, aucune carte ne
   * l'est : elles restent cliquables pour obtenir une explication, mais elles
   * ne doivent ni s'éclairer ni prendre le curseur de la main.
   */
  interactive?: boolean;
  onSelect?: (card: CardId) => void;
}

export function Card({
  card,
  width,
  trump = false,
  muted = false,
  interactive: playableNow,
  onSelect,
  ...rest
}: CardProps) {
  const theme = useStore((state) => state.deckTheme);
  const suit = suitOf(card);
  // Une carte injouable reste cliquable : le clic sert à demander pourquoi.
  const clickable = Boolean(onSelect);
  const interactive = clickable && (playableNow ?? !muted);

  const index = (
    <>
      <span className="card__rank">{rankLabel(card)}</span>
      <span className="card__suit">{suitSymbol(suit)}</span>
    </>
  );

  return (
    <motion.div
      {...rest}
      className={[
        'card',
        trump ? 'card--trump' : '',
        muted ? 'card--muted' : '',
        interactive ? 'card--playable' : '',
        rest.className ?? '',
      ]
        .filter(Boolean)
        .join(' ')}
      style={
        {
          '--card-w': `${width}px`,
          '--suit-ink': suitColor(suit, theme),
          ...rest.style,
        } as React.CSSProperties
      }
      onClick={clickable ? () => onSelect?.(card) : undefined}
      role={clickable ? 'button' : undefined}
      // La carte reste atteignable au clavier même injouable : on doit pouvoir
      // parcourir sa main pour préparer le coup suivant.
      tabIndex={clickable ? 0 : undefined}
      aria-disabled={clickable && !interactive ? true : undefined}
      onKeyDown={
        clickable
          ? (event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                onSelect?.(card);
              }
            }
          : undefined
      }
      aria-label={
        interactive
          ? `Jouer ${cardArticle(card)} ${cardName(card)}`
          : muted
            ? `${cardName(card)} — injouable ici`
            : undefined
      }
    >
      <img className="card__art" src={cardImage(card, theme)} alt="" draggable={false} />
      <span className="card__index">{index}</span>
      <span className="card__index card__index--br" aria-hidden>
        {index}
      </span>
      <span className="sr-only">
        {cardName(card)}
        {trump ? ', atout' : ''}
      </span>
    </motion.div>
  );
}

interface CardBackProps extends HTMLMotionProps<'div'> {
  width: number;
}

export function CardBack({ width, ...rest }: CardBackProps) {
  return (
    <motion.div
      {...rest}
      className={['card-back', rest.className ?? ''].filter(Boolean).join(' ')}
      style={{ '--card-w': `${width}px`, ...rest.style } as React.CSSProperties}
      aria-hidden
    />
  );
}

/** Emplacement vide du pli, pour que le centre garde sa géométrie. */
export function CardSlot({ width }: { width: number }) {
  return <div className="card-slot" style={{ '--card-w': `${width}px` } as React.CSSProperties} />;
}
