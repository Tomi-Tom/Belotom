import { animate, motion, useMotionValue, type HTMLMotionProps } from 'motion/react';
import { useRef } from 'react';

import { suitOf, type Card as CardId } from '@belotom/engine';

import { cardArticle, cardImage, cardName, rankLabel, suitColor, suitSymbol } from '../lib/cards.js';
import { useStore } from '../lib/store.js';

interface CardProps extends Omit<HTMLMotionProps<'div'>, 'children' | 'onSelect'> {
  /** L'élément peint, pour mesurer la carte quand elle part ou arrive en vol. */
  ref?: React.Ref<HTMLDivElement>;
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
  /**
   * Carte levée hors de l'éventail, en attente de son second appui.
   *
   * Elle porte un liseré d'or et une étiquette « Jouer » : le liseré dit
   * « c'est celle-là », l'étiquette dit ce que fera le prochain appui. Sans le
   * mot, on croit que la carte est simplement sélectionnée et l'on cherche
   * ailleurs le bouton qui valide.
   */
  armed?: boolean;
  /**
   * Carte en cours de distribution : elle porte la classe d'impact et prévient
   * quand elle s'est posée. Une carte qui flotte jusqu'à sa place n'a pas de
   * poids ; une carte qui claque en a un.
   */
  deal?: boolean;
  /** Appelé à la fin de l'animation de distribution — c'est là que ça claque. */
  onLanded?: () => void;
  onSelect?: (card: CardId) => void;
  /**
   * Survol à la Balatro : la carte s'incline vers le pointeur (8° au plus) et
   * le vernis accroche la lampe. Seulement à la souris, hors palier bas et
   * hors mouvement réduit.
   */
  tilt?: boolean;
}

/** Inclinaison maximale au survol, en degrés. */
const INCLINAISON = 8;

function inclinable(): boolean {
  const racine = document.documentElement.dataset;
  return racine.palier !== 'bas' && racine.mouvement !== 'reduit';
}

export function Card({
  card,
  width,
  trump = false,
  muted = false,
  interactive: playableNow,
  armed = false,
  deal = false,
  onLanded,
  onSelect,
  tilt = false,
  ...rest
}: CardProps) {
  const rotateX = useMotionValue(0);
  const rotateY = useMotionValue(0);
  const boite = useRef<DOMRect | null>(null);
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

  // Le survol se lit sans rendu React : un attribut et deux valeurs animées.
  const survol = tilt
    ? {
        onPointerEnter: (event: React.PointerEvent<HTMLDivElement>) => {
          if (event.pointerType !== 'mouse') return;
          event.currentTarget.dataset.leve = 'true';
          boite.current = event.currentTarget.getBoundingClientRect();
        },
        onPointerMove: (event: React.PointerEvent<HTMLDivElement>) => {
          if (event.pointerType !== 'mouse' || !inclinable()) return;
          const b = boite.current ?? (boite.current = event.currentTarget.getBoundingClientRect());
          const px = Math.max(0, Math.min(1, (event.clientX - b.left) / b.width));
          const py = Math.max(0, Math.min(1, (event.clientY - b.top) / b.height));
          rotateY.set((px - 0.5) * 2 * INCLINAISON);
          rotateX.set((0.5 - py) * 2 * INCLINAISON);
          event.currentTarget.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
          event.currentTarget.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
        },
        onPointerLeave: (event: React.PointerEvent<HTMLDivElement>) => {
          delete event.currentTarget.dataset.leve;
          boite.current = null;
          animate(rotateX, 0, { duration: 0.18 });
          animate(rotateY, 0, { duration: 0.18 });
        },
      }
    : {};

  return (
    <motion.div
      {...rest}
      {...survol}
      className={[
        'card',
        trump ? 'card--trump' : '',
        muted ? 'card--muted' : '',
        interactive ? 'card--playable' : '',
        armed ? 'card--armed' : '',
        deal ? 'card--deal' : '',
        rest.className ?? '',
      ]
        .filter(Boolean)
        .join(' ')}
      style={
        {
          '--card-w': `${width}px`,
          '--suit-ink': suitColor(suit, theme),
          ...(tilt ? { rotateX, rotateY, transformPerspective: 700 } : {}),
          ...rest.style,
        } as React.CSSProperties
      }
      onAnimationComplete={deal ? onLanded : rest.onAnimationComplete}
      onClick={clickable ? () => onSelect?.(card) : undefined}
      // Repère lu par la remise à plat au clic hors main : sans lui, l'appui de
      // confirmation s'annulerait lui-même avant d'être traité.
      data-armed={armed ? 'true' : undefined}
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
        armed
          ? `Confirmer : jouer ${cardArticle(card)}${cardName(card)}`
          : interactive
            ? `Jouer ${cardArticle(card)}${cardName(card)}`
            : muted
              ? `${cardName(card)} — injouable ici`
              : undefined
      }
    >
      {/* Deux ombres sous la carte, selon la lampe (voir `bistrot.css`). */}
      <span className="card__ombre card__ombre--ambiance" aria-hidden />
      <span className="card__ombre card__ombre--contact" aria-hidden />
      <img className="card__art" src={cardImage(card, theme)} alt="" draggable={false} />
      {tilt && <span className="card__reflet" aria-hidden />}
      {interactive && <span className="card__glow" aria-hidden />}
      <span className="card__index">{index}</span>
      <span className="card__index card__index--br" aria-hidden>
        {index}
      </span>
      {armed && (
        <span className="card__confirm" aria-hidden="true">
          Jouer
        </span>
      )}
      <span className="sr-only">
        {cardName(card)}
        {trump ? ', atout' : ''}
      </span>
    </motion.div>
  );
}

interface CardBackProps extends HTMLMotionProps<'div'> {
  ref?: React.Ref<HTMLDivElement>;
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
