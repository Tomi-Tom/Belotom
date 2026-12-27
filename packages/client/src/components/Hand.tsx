import { useEffect, useRef, useState } from 'react';

import { sortHand, suitOf, type Card as CardId, type Suit } from '@belotom/engine';

import { useFlightLanding, useFlightSource, type Anchor } from '../anim/flight.js';
import { DEAL, DEAL_DURATION_MS, dealDelay, REFUSAL_SHAKE_MS, SPRING, Z, zHandCard } from '../anim/tokens.js';
import { CLEAR_MS, cardTransition } from '../lib/handAnimation.js';
import { fanTransform } from '../lib/layout.js';
import { distribution } from '../audio/bruitages.js';
import { Card } from './Card.js';

interface HandProps {
  cards: readonly CardId[];
  playable: readonly CardId[];
  trump: Suit | null;
  /**
   * Couleur envisagée pendant les enchères : la carte retournée au premier
   * tour, celle que le joueur pointe au second. Les cartes concernées prennent
   * la parure de l'atout, puisque c'est exactement ce qu'elles deviendraient —
   * on décide en voyant sa future force, pas en la reconstituant de tête.
   */
  previewSuit?: Suit | null;
  width: number;
  /** Écart de centre à centre entre deux cartes : la cible du pouce. */
  step: number;
  /**
   * Ouverture de l'éventail, décidée par la mise en page.
   *
   * Le galbe est ce qu'on sacrifie en dernier et en premier : une carte inclinée
   * déborde de sa largeur, et sur un écran étroit ce débordement passait le bord.
   * `Hand` ne le calcule pas — c'est une question de place, pas de cartes.
   */
  fanSpread: number;
  /**
   * Pointeur sans survol.
   *
   * Sur un écran tactile, la carte désignée se lève d'abord et n'est jouée
   * qu'au second appui. Ce n'est pas une précaution générale : c'est
   * l'arithmétique de l'éventail. Huit cartes sur 390 px laissent 43 px de
   * tranche par carte, un demi-millimètre sous le pouce moyen, et une carte
   * jouée par erreur ne se reprend pas. La carte levée, elle, fait sa largeur
   * entière — et l'on voit ce qu'on s'apprête à faire avant de le faire.
   */
  coarse: boolean;
  /** Change à chaque donne : rejoue l'animation de distribution. */
  dealKey: number;
  /** Rang du joueur dans l'ordre de service, pour cadencer la distribution. */
  dealOrder: number;
  myTurn: boolean;
  /** Vrai quand ce n'est pas le tour du joueur : la main recule d'un cran. */
  idle: boolean;
  onPlay: (card: CardId) => void;
  /** Appelé quand le joueur tente une carte interdite. */
  onRefuse: (card: CardId) => void;
  /**
   * Le joueur vient d'annoncer belote ou rebelote.
   *
   * C'est le seul moment de la belote où l'on gagne des points en parlant. Le
   * roi et la dame d'atout se penchent l'un vers l'autre, prennent un liseré
   * doré. Les verres, eux, tintent depuis l'évènement du moteur, pour tous
   * les joueurs (voir `audio/declencheurs`).
   */
  beloteAnnounced?: boolean;
  /**
   * D'où partent les cartes servies : le paquet, devant le donneur. Rien
   * quand la table n'est pas encore à l'écran — la carte apparaît alors sans
   * voler.
   */
  dealFrom?: () => Anchor | null;
  /**
   * Fenêtre basse : la main ne montre que le haut des cartes, là où sont les
   * index. Le bas passe sous le bord de l'écran, comme une main tenue.
   */
  peek?: boolean;
}

export function Hand({
  cards,
  playable,
  trump,
  previewSuit = null,
  width,
  step,
  fanSpread,
  coarse,
  dealKey,
  dealOrder,
  myTurn,
  idle,
  onPlay,
  onRefuse,
  beloteAnnounced = false,
  dealFrom,
  peek = false,
}: HandProps) {
  // Pendant les encheres, `trump` est encore nul : la couleur envisagee tient
  // sa place, pour l'ordre de la main comme pour le lisere dore.
  const shownTrump = trump ?? previewSuit;
  const playableSet = new Set(playable);
  // Le refus se voit autant qu'il se lit : la carte tressaute sur place.
  const [refused, setRefused] = useState<CardId | null>(null);

  /**
   * La main se vide avant de se remplir.
   *
   * Une redonne remplaçait huit cartes par huit autres dans le même souffle :
   * les anciennes disparaissaient d'un coup pendant que les nouvelles
   * arrivaient, et l'on voyait un éventail se déchirer plutôt qu'un pli se
   * ramasser. On garde donc l'ancienne main le temps qu'elle descende hors du
   * cadre — le geste de quelqu'un qui rassemble ses cartes avant de rendre le
   * paquet — et la distribution ne commence qu'après.
   */
  const [shown, setShown] = useState({ key: dealKey, cards });
  const [clearing, setClearing] = useState(false);

  useEffect(() => {
    if (dealKey === shown.key) {
      setShown({ key: dealKey, cards });
      return;
    }
    setClearing(true);
    const timer = setTimeout(() => {
      setShown({ key: dealKey, cards });
      setClearing(false);
    }, CLEAR_MS);
    return () => clearTimeout(timer);
  }, [dealKey, cards, shown.key]);

  /**
   * Le délai de distribution ne vaut que pour la distribution.
   *
   * Il était appliqué à *toutes* les animations de la carte, y compris au
   * réordonnancement du second tour d'enchères : survoler une couleur faisait
   * attendre à chaque carte son rang de service — jusqu'à quatre dixièmes de
   * seconde — avant de bouger. L'éventail se réorganisait alors par saccades,
   * carte après carte, au lieu de glisser d'un bloc.
   */
  const [dealing, setDealing] = useState(true);

  useEffect(() => {
    setDealing(true);
    const timer = setTimeout(() => setDealing(false), DEAL_DURATION_MS);
    return () => clearTimeout(timer);
  }, [shown.key]);

  /*
   * Dans une même donne, la main affichée suit les cartes reçues *dans le même
   * rendu* : une carte jouée doit disparaître ici au moment exact où elle
   * apparaît au pli, sans attendre un effet. C'est ce qui permet au pli de
   * retrouver son point de départ et de la faire voler depuis la main.
   */
  const hand = dealKey === shown.key ? cards : shown.cards;
  const ordered = sortHand(hand, shownTrump);
  /*
   * Ce qui déplace une carte dans l'éventail : l'ordre des cartes, leur
   * nombre, leur taille. Motion ne mesure la main qu'à ce changement-là ; sans
   * cette clé, il relevait les huit boîtes (et le défilement de la page) à
   * chaque rendu de la table — un pli lu, un score inscrit, une bulle — et
   * c'étaient les images longues du ramassage sur une machine lente.
   */
  const layoutKey = `${ordered.join(',')}|${width}|${step}|${fanSpread}`;

  /*
   * Les cartes qui arrivent hors distribution — le complément après la prise —
   * partent du paquet l'une après l'autre, pas toutes dans le même souffle. On
   * les reconnaît à ce qu'elles n'étaient pas dans la main au rendu précédent.
   */
  const previous = useRef<{ key: number; cards: readonly CardId[] }>({ key: -1, cards: [] });
  const newcomers =
    previous.current.key === shown.key
      ? hand.filter((card) => !previous.current.cards.includes(card))
      : [];
  useEffect(() => {
    previous.current = { key: shown.key, cards: hand };
  }, [shown.key, hand]);

  /**
   * La carte levée, en attente de son second appui.
   *
   * Elle ne survit à rien : ni au tour qui passe, ni à la main qui change, ni à
   * la donne suivante. Une carte restée levée d'un tour sur l'autre ferait
   * partir un pli au premier appui, exactement là où la levée sert à l'éviter.
   */
  const [armed, setArmed] = useState<CardId | null>(null);

  /** Les cartes déjà servies, pour ne sonner qu'une fois chacune. */
  const atterries = useRef(new Set<string>());

  useEffect(() => {
    setArmed(null);
  }, [myTurn, shown.key, cards]);

  // Un appui hors de la main repose la carte : sur un écran tactile il n'y a
  // pas d'échappement, et sans cela la carte levée n'a aucun chemin de retour.
  useEffect(() => {
    if (armed === null) return;
    const onPointer = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Element && target.closest('[data-armed="true"]')) return;
      setArmed(null);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setArmed(null);
    };
    window.addEventListener('pointerdown', onPointer);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onPointer);
      window.removeEventListener('keydown', onKey);
    };
  }, [armed]);

  const refuse = (card: CardId) => {
    setArmed(null);
    setRefused(card);
    setTimeout(() => setRefused((current) => (current === card ? null : current)), REFUSAL_SHAKE_MS);
    onRefuse(card);
  };

  /** Au doigt : le premier appui lève, le second joue. À la souris : un clic joue. */
  const select = (card: CardId) => {
    if (!coarse) {
      onPlay(card);
      return;
    }
    if (armed === card) {
      setArmed(null);
      onPlay(card);
      return;
    }
    setArmed(card);
  };

  return (
    <div
      className={`relative flex justify-center ${peek ? 'items-start pt-3' : 'items-center'} ${
        idle ? 'hand--idle' : ''
      } ${
        playable.length > 1 && playable.length === cards.length ? 'hand--all-playable' : ''
      }`}
      style={{ height: peek ? width * 1.42 * 0.78 + 14 : width * 1.42 + 56 }}
      role="group"
      aria-label="Votre main"
    >
      {/* La clé porte le numéro de donne, et pas seulement la carte : sans
          cela, une carte redonnée à l'identique — ce qui arrive à chaque
          redonne, et systématiquement quand personne n'a pris — resterait
          montée d'une donne sur l'autre et ne repartirait jamais du paquet.

          Pas d'`AnimatePresence` : une carte jouée doit quitter la main dans
          le rendu même où elle arrive au pli, pour que son départ soit noté
          avant que le pli ne le cherche (voir `anim/flight.ts`). */}
      {ordered.map((card, index) => {
        const { angle, lift, offset } = fanTransform(index, ordered.length, width, step, fanSpread);
        const isPlayable = playableSet.has(card);
        const isArmed = armed === card;
        const cle = `${shown.key}:${card}`;
        // Le roi et la dame de l'atout : les deux cartes du contrat.
        const isBelote =
          beloteAnnounced &&
          shownTrump !== null &&
          suitOf(card) === shownTrump &&
          (card.startsWith('K') || card.startsWith('Q'));
        const newcomer = newcomers.indexOf(card);
        return (
          <HandCard
            key={cle}
            flightKey={cle}
            card={card}
            dealFrom={dealFrom}
            flightDelay={
              dealing
                ? dealDelay(dealOrder, index)
                : DEAL.packet + dealOrder * DEAL.seat * 0.5 + Math.max(0, newcomer) * DEAL.card * 2
            }
            onTouched={() => {
              // Une fois par carte et par donne : le glissé du carton.
              if (atterries.current.has(cle)) return;
              atterries.current.add(cle);
              distribution();
            }}
            armed={isArmed}
            className={isBelote ? 'card--belote' : undefined}
            // Le suivi de position est explicite : c'est lui qui fait glisser
            // les cartes vers leur nouveau rang quand l'atout envisagé change.
            layout
            layoutDependency={layoutKey}
            width={width}
            trump={shownTrump !== null && suitOf(card) === shownTrump}
            muted={myTurn && !isPlayable}
            interactive={myTurn && isPlayable}
            onSelect={myTurn && isPlayable ? select : refuse}
            style={{
              marginInline: -offset / 2,
              // La carte levée passe devant toutes ses voisines, y compris
              // celles qui viennent après elle dans l'éventail.
              zIndex: isArmed ? Z.held : zHandCard(index),
              transformOrigin: '50% 130%',
            }}
            // La carte naît à sa place : c'est sa copie, dans la couche de
            // vol, qui fait le trajet depuis le paquet (voir `HandCard`).
            initial={false}
            animate={
              clearing
                ? { y: width * 0.5, opacity: 0, scale: 0.9, rotate: angle * 0.4 }
                : {
                    // La carte levée sort franchement de l'éventail : elle
                    // n'est plus une tranche de 43 px mais une carte entière,
                    // et c'est elle, désormais, qu'on vise.
                    y: isArmed ? lift - width * 0.42 : lift,
                    opacity: 1,
                    scale: isArmed ? 1.06 : 1,
                    rotate: isArmed ? 0 : angle,
                    x: refused === card ? [0, -7, 7, -5, 5, 0] : 0,
                  }
            }
            whileHover={isPlayable ? { y: lift - 26, scale: 1.06, zIndex: Z.hovered } : undefined}
            tilt={isPlayable && !coarse}
            transition={cardTransition({ clearing, dealing: false }, index, dealOrder)}
          />
        );
      })}
    </div>
  );
}

type HandCardProps = React.ComponentProps<typeof Card> & {
  flightKey: string;
  dealFrom?: (() => Anchor | null) | undefined;
  flightDelay: number;
  /** La carte servie touche sa place dans l'éventail. */
  onTouched: () => void;
};

/**
 * Une carte de la main, avec ses deux bouts de voyage.
 *
 * Quand elle quitte la main (jouée), sa place est notée : la carte du pli
 * partira de là, dans la couche de vol, au-dessus de tout. Quand elle arrive
 * (distribuée, complétée), elle reste cachée pendant que sa copie vole depuis
 * le paquet du donneur en se retournant, et se montre à l'atterrissage.
 */
export function HandCard({ flightKey, dealFrom, flightDelay, onTouched, card, trump, ...rest }: HandCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  useFlightSource(ref, flightKey);
  useFlightLanding(ref, flightKey, {
    face: card,
    trump,
    flip: true,
    fallback: dealFrom,
    delay: flightDelay,
    transition: SPRING.deal,
    onTouch: onTouched,
  });
  return <Card ref={ref} card={card} trump={trump} {...rest} />;
}
