import { useEffect, useRef, useState } from 'react';

import { sortHand, suitOf, type Card as CardId, type Suit } from '@belotom/engine';

import type { Anchor } from '../../anim/flight.js';
import { DEAL, DEAL_DURATION_MS, dealDelay, REFUSAL_SHAKE_MS, SPRING, Z, zHandCard } from '../../anim/tokens.js';
import { distribution } from '../../audio/bruitages.js';
import { toucherPose, toucherRefus, toucherSeuil } from '../../lib/toucher.js';
import { HandCard } from '../Hand.js';
import { carteAuTapis, gesteJoue, placerMain, RAPPORT, type MesuresPoche } from './placement.js';

/** Sous cette distance, le doigt tape ; au-delà, il tient la carte. */
const PRISE = 9;
/** Un clic qui suit un geste de si près en est la traîne : on l'ignore. */
const TRAINE_MS = 320;
/** Filet : si la table n'a rien répondu, la carte revient en main. */
const ATTENTE_MS = 6000;

interface Geste {
  id: number;
  carte: CardId;
  porte: HTMLElement;
  x0: number;
  y0: number;
  dx: number;
  dy: number;
  tenue: boolean;
  jouable: boolean;
  arme: boolean;
  traces: { y: number; t: number }[];
}

export interface MainPocheProps {
  cards: readonly CardId[];
  playable: readonly CardId[];
  trump: Suit | null;
  /** Couleur envisagée pendant les enchères : la main se range comme si. */
  previewSuit: Suit | null;
  mesures: MesuresPoche;
  dealKey: number;
  dealOrder: number;
  myTurn: boolean;
  beloteAnnounced: boolean;
  /** La carte levée au doigt, que le bouton d'action propose de jouer. */
  levee: CardId | null;
  onLevee: (card: CardId | null) => void;
  /** Rend `undefined` quand la table a refusé : la carte revient. */
  onPlay: (card: CardId) => Promise<unknown>;
  onRefuse: (card: CardId) => void;
  /** La carte tenue approche du tapis, l'atteint, ou n'est plus tenue. */
  onApproche: (etat: 'tenue' | 'prete' | null) => void;
  dealFrom: () => Anchor | null;
}

/**
 * Ma main, au téléphone. Le geste de la maison : on pousse sa carte sur le
 * tapis.
 *
 * Le doigt pose, la carte se soulève et le suit ; passé le bord, le tapis
 * s'allume ; on lâche, elle est jouée. Ramenée vers soi, elle reprend sa
 * place. Sans geste : un appui lève la carte, un second (ou le bouton d'or)
 * la joue. Pendant le geste rien ne passe par React : la position s'écrit sur
 * le nœud.
 */
export function MainPoche({
  cards,
  playable,
  trump,
  previewSuit,
  mesures,
  dealKey,
  dealOrder,
  myTurn,
  beloteAnnounced,
  levee,
  onLevee,
  onPlay,
  onRefuse,
  onApproche,
  dealFrom,
}: MainPocheProps) {
  const atoutMontre = trump ?? previewSuit;
  const triees = sortHand(cards, atoutMontre);
  const places = placerMain(triees.length, mesures);
  const jouables = new Set(playable);
  const choixOuvert = playable.length > 0 && playable.length < cards.length;

  const geste = useRef<Geste | null>(null);
  const finDeGeste = useRef(0);
  const [refusee, setRefusee] = useState<CardId | null>(null);
  /** Posée sur le tapis, en attente de la réponse de la table. */
  const [partie, setPartie] = useState<CardId | null>(null);
  const portes = useRef(new Map<CardId, HTMLElement>());

  // La distribution cadence les huit cartes ; le complément, les siennes.
  const [sert, setSert] = useState(true);
  useEffect(() => {
    setSert(true);
    const fin = setTimeout(() => setSert(false), DEAL_DURATION_MS);
    return () => clearTimeout(fin);
  }, [dealKey]);
  const avant = useRef<{ key: number; cards: readonly CardId[] }>({ key: -1, cards: [] });
  const nouvelles =
    avant.current.key === dealKey ? cards.filter((c) => !avant.current.cards.includes(c)) : [];
  useEffect(() => {
    avant.current = { key: dealKey, cards };
  }, [dealKey, cards]);
  const servies = useRef(new Set<string>());

  const reposer = (porte: HTMLElement | undefined): void => {
    if (!porte) return;
    porte.style.transform = '';
    delete porte.dataset.tenue;
  };

  // Une carte partie qui n'est plus en main a été acceptée ; sinon elle revient.
  useEffect(() => {
    if (partie === null) return;
    if (!cards.includes(partie)) {
      setPartie(null);
      return;
    }
    const filet = setTimeout(() => {
      reposer(portes.current.get(partie));
      setPartie(null);
    }, ATTENTE_MS);
    return () => clearTimeout(filet);
  }, [partie, cards]);

  // La carte levée ne survit pas au tour, ni à la main qui change.
  const signature = `${dealKey}|${myTurn}|${cards.length}`;
  const oublier = useRef(onLevee);
  oublier.current = onLevee;
  useEffect(() => oublier.current(null), [signature]);

  const jouer = (carte: CardId): void => {
    toucherPose();
    setPartie(carte);
    onLevee(null);
    void onPlay(carte).then((reponse) => {
      if (reponse !== undefined) return;
      reposer(portes.current.get(carte));
      setPartie((actuelle) => (actuelle === carte ? null : actuelle));
    });
  };

  const refuser = (carte: CardId): void => {
    toucherRefus();
    onLevee(null);
    setRefusee(carte);
    setTimeout(() => setRefusee((c) => (c === carte ? null : c)), REFUSAL_SHAKE_MS);
    onRefuse(carte);
  };

  const taper = (carte: CardId): void => {
    if (partie !== null || performance.now() - finDeGeste.current < TRAINE_MS) return;
    if (!myTurn || !jouables.has(carte)) refuser(carte);
    else if (levee === carte) jouer(carte);
    else onLevee(carte);
  };

  const prendre = (event: React.PointerEvent): void => {
    if (!event.isPrimary || geste.current || partie !== null || event.button !== 0) return;
    const porte = (event.target as Element).closest<HTMLElement>('[data-carte]');
    if (!porte) return;
    const carte = porte.dataset.carte as CardId;
    geste.current = {
      id: event.pointerId,
      carte,
      porte,
      x0: event.clientX,
      y0: event.clientY,
      dx: 0,
      dy: 0,
      tenue: false,
      jouable: myTurn && jouables.has(carte),
      arme: false,
      traces: [{ y: event.clientY, t: event.timeStamp }],
    };
    // Réponse immédiate : la carte touchée se décolle avant tout mouvement.
    porte.dataset.touchee = 'true';
  };

  const suivre = (event: React.PointerEvent): void => {
    const g = geste.current;
    if (!g || g.id !== event.pointerId) return;
    g.dx = event.clientX - g.x0;
    g.dy = event.clientY - g.y0;
    g.traces.push({ y: event.clientY, t: event.timeStamp });
    if (g.traces.length > 5) g.traces.shift();
    if (!g.tenue) {
      if (Math.hypot(g.dx, g.dy) < PRISE) return;
      g.tenue = true;
      g.porte.dataset.tenue = 'true';
      if (levee !== null) onLevee(null);
      if (g.jouable) onApproche('tenue');
    }
    // Une carte interdite tire sur l'élastique : elle bouge, elle ne part pas.
    const k = g.jouable ? 1 : 0.22;
    // Elle se dégage au-dessus du doigt, qui sinon la cacherait.
    const leve = Math.min(34, Math.max(0, -g.dy) * 0.6 + 10);
    g.porte.style.transform = `translate3d(${g.dx * k}px, ${g.dy * k - leve}px, 0) scale(1.06)`;
    const arme = g.jouable && carteAuTapis(g);
    if (arme !== g.arme) {
      g.arme = arme;
      if (arme) toucherSeuil();
      onApproche(arme ? 'prete' : 'tenue');
    }
  };

  const lacher = (event: React.PointerEvent, annule = false): void => {
    const g = geste.current;
    if (!g || g.id !== event.pointerId) return;
    geste.current = null;
    delete g.porte.dataset.touchee;
    if (!g.tenue) return;
    finDeGeste.current = performance.now();
    onApproche(null);
    const premiere = g.traces[0]!;
    const duree = Math.max(1, event.timeStamp - premiere.t);
    const vy = ((g.traces.at(-1)?.y ?? premiere.y) - premiere.y) / duree;
    const voulu = !annule && gesteJoue({ dx: g.dx, dy: g.dy, vy });
    if (voulu && g.jouable) {
      // Elle reste où le doigt l'a laissée : c'est de là qu'elle vole au pli.
      jouer(g.carte);
      return;
    }
    reposer(g.porte);
    if (voulu) refuser(g.carte);
  };

  // Un appui ailleurs repose la carte levée.
  useEffect(() => {
    if (levee === null) return;
    const ailleurs = (event: PointerEvent): void => {
      const cible = event.target;
      if (cible instanceof Element && cible.closest('[data-armed="true"], [data-jouer]')) return;
      oublier.current(null);
    };
    window.addEventListener('pointerdown', ailleurs);
    return () => window.removeEventListener('pointerdown', ailleurs);
  }, [levee]);

  return (
    <div
      className={`main-poche${myTurn ? '' : ' hand--idle'}${
        playable.length > 1 && !choixOuvert ? ' hand--all-playable' : ''
      }`}
      style={{ width: mesures.main, height: mesures.hauteurMain }}
      role="group"
      aria-label="Votre main"
      onPointerDown={prendre}
      onPointerMove={suivre}
      onPointerUp={(event) => lacher(event)}
      onPointerCancel={(event) => lacher(event, true)}
    >
      {triees.map((carte, index) => {
        const place = places[index]!;
        const jouable = jouables.has(carte);
        const cle = `${dealKey}:${carte}`;
        const estLevee = levee === carte;
        const belote =
          beloteAnnounced &&
          atoutMontre !== null &&
          suitOf(carte) === atoutMontre &&
          (carte.startsWith('K') || carte.startsWith('Q'));
        // Quand il faut fournir, ce qui est jouable dépasse : la lumière seule
        // ne suffit pas à le dire.
        // Levée, une carte du rang de derrière passe devant sans monter : elle
        // se voit entière et ne couvre pas le bouton.
        const depasse = estLevee
          ? place.rang === 0 ? 10 : mesures.carte * RAPPORT * 0.34
          : choixOuvert && jouable ? 9 : 0;
        return (
          <div
            key={cle}
            className="main-poche__place"
            style={{
              width: mesures.carte,
              transform: `translate(${place.x}px, ${place.y - depasse}px)`,
              zIndex: estLevee ? Z.held : zHandCard(index),
            }}
          >
            <div
              className="main-poche__porte"
              data-carte={carte}
              data-partie={partie === carte ? 'true' : undefined}
              ref={(noeud) => {
                if (noeud) portes.current.set(carte, noeud);
                else portes.current.delete(carte);
              }}
            >
              <HandCard
                flightKey={cle}
                card={carte}
                dealFrom={dealFrom}
                flightDelay={
                  sert
                    ? dealDelay(dealOrder, index)
                    : DEAL.packet + dealOrder * DEAL.seat * 0.5 + Math.max(0, nouvelles.indexOf(carte)) * DEAL.card * 2
                }
                onTouched={() => {
                  if (servies.current.has(cle)) return;
                  servies.current.add(cle);
                  distribution();
                }}
                armed={estLevee}
                className={belote ? 'card--belote' : undefined}
                width={mesures.carte}
                trump={atoutMontre !== null && suitOf(carte) === atoutMontre}
                muted={myTurn && !jouable}
                interactive={myTurn && jouable}
                onSelect={taper}
                initial={false}
                animate={{
                  rotate: estLevee ? 0 : place.angle,
                  x: refusee === carte ? [0, -7, 7, -5, 5, 0] : 0,
                }}
                transition={SPRING.card}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
