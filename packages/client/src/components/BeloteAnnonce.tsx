import { useEffect, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';

import { BELOTE_PHASES, type Suit } from '@belotom/engine';

import { BELOTE_ANNONCE } from '../anim/tokens.js';
import { ENSEIGNES } from '../decor/peinture.js';
import type { BeloteBeat } from '../lib/cries.js';
import { Card } from './Card.js';
import '../styles/belote-annonce.css';

/**
 * « Belote ! », « Rebelote ! » : le coup de tampon de la maquette de l'atelier,
 * en plein écran, à l'encre du Bistrot.
 *
 * Belote (1 750 ms) : les rayons tournent, le roi d'atout claque depuis le
 * coin, l'éclair, « Belote ! » tamponné, la secousse, la gerbe d'éclats.
 * Rebelote (2 500 ms) : le fond change, la dame claque de l'autre côté, les
 * deux figures font un V, « Rebelote ! » bat trois fois, puis « +20 points »
 * rebondit — les points ne sont acquis qu'à ce moment-là.
 *
 * L'annonce couvre l'écran mais ne capte rien (`pointer-events: none`), et
 * il n'y a rien à passer : c'est la partie qui l'attend. Le moteur retient
 * l'envoi le temps exact de l'annonce (`DISPLAY_HOLD.belote`, `.rebelote`) ;
 * elle part quand la carte s'est posée (`BELOTE_PHASES.lead`) et s'efface
 * d'elle-même. Elle n'anime que `transform` et `opacity`.
 */
export function BeloteAnnonce({
  beat,
  moi,
  reduced,
  onDone,
}: {
  beat: BeloteBeat;
  /** C'est moi qui annonce : « Tu annonces ». */
  moi: boolean;
  /** Mouvement réduit : l'état final tout de suite, pour la même durée. */
  reduced: boolean;
  onDone: (id: number) => void;
}) {
  const [shown, setShown] = useState(false);
  const life = BELOTE_PHASES[beat.step];

  useEffect(() => {
    const start = setTimeout(() => setShown(true), BELOTE_PHASES.lead);
    const end = setTimeout(() => onDone(beat.id), BELOTE_PHASES.lead + life);
    return () => {
      clearTimeout(start);
      clearTimeout(end);
    };
  }, [beat.id, life, onDone]);

  if (!shown) return null;
  const rebelote = beat.step === 'rebelote';

  // Posée sur le document, comme la couche de vol : l'annonce passe aussi
  // devant une carte encore en l'air (`Z.flight` < `Z.bubbles`).
  return createPortal(
    <div
      className="annonce"
      data-annonce-belote={beat.step}
      data-seat={beat.seat}
      data-reduced={reduced ? 'true' : undefined}
      style={
        {
          '--vie': `${life}ms`,
          '--sortie': `${BELOTE_ANNONCE.sortie}ms`,
        } as CSSProperties
      }
      aria-hidden
    >
      <div className="annonce__scene" data-beat={beat.step}>
        <div className="annonce__rayons" />
        <div className="annonce__papier" />
        <Gerbe trump={beat.trump} />
        <div className="annonce__cartes">
          <div className="annonce__carte annonce__carte--roi">
            <Figure card={`K${beat.trump}`} />
          </div>
          {rebelote && (
            <div className="annonce__carte annonce__carte--dame">
              <Figure card={`Q${beat.trump}`} />
            </div>
          )}
        </div>
        <div className="annonce__mots">
          <p className="annonce__mot annonce__mot--belote">
            <span className="annonce__encre">Belote !</span>
          </p>
          {rebelote && (
            <p className="annonce__mot annonce__mot--rebelote">
              <span className="annonce__encre">Rebelote !</span>
            </p>
          )}
          <p className="annonce__qui">{moi ? 'Tu annonces' : `${beat.name} annonce`}</p>
        </div>
        <div className="annonce__eclair" />
        {rebelote && (
          <div className="annonce__plus">
            <span className="annonce__plus-chiffre">+20</span> <span className="annonce__plus-mot">points</span>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

/** Une vraie carte du jeu, avec l'ombre franche de la maquette. */
function Figure({ card }: { card: `${'K' | 'Q'}${Suit}` }) {
  return (
    <div className="annonce__figure">
      <Card card={card} width={100} style={{ '--card-w': 'var(--tw)' } as CSSProperties} />
    </div>
  );
}

/**
 * Les éclats de la gerbe : positions fixes, donc le même feu à chaque fois
 * (ceux de la maquette, à l'identique). Deux sur trois sont des enseignes,
 * surtout celle de l'atout ; le troisième, une pastille crème.
 */
const ECLATS = Array.from({ length: 26 }, (_, i) => {
  const angle = (i / 26) * Math.PI * 2 + (i % 2 ? 0.14 : -0.08);
  const reach = 30 + ((i * 37) % 28);
  return {
    x: Math.round(Math.cos(angle) * reach * 10) / 10,
    y: Math.round(Math.sin(angle) * reach * 10) / 10,
    r: (i * 67) % 360,
    d: (i * 13) % 90,
    z: 0.8 + ((i * 7) % 8) / 10,
  };
});

const ROUGES = new Set<Suit>(['H', 'D']);

function Gerbe({ trump }: { trump: Suit }) {
  const suits: Suit[] = [trump, trump, 'D', trump, 'H', trump, 'C', 'S'];
  return (
    <div className="annonce__gerbe" aria-hidden>
      {ECLATS.map((eclat, i) => {
        const style = {
          '--x': `${eclat.x}cqmax`,
          '--y': `${eclat.y}cqmin`,
          '--r': `${eclat.r}deg`,
          '--z': eclat.z,
          animationDelay: `${120 + eclat.d}ms`,
        } as CSSProperties;
        if (i % 3 === 2) return <span key={i} className="annonce__eclat annonce__eclat--point" style={style} />;
        const suit = suits[i % suits.length]!;
        return (
          <span key={i} className="annonce__eclat" style={style}>
            <svg viewBox="-11 -11 22 22" className={ROUGES.has(suit) ? 'annonce__enseigne--rouge' : undefined}>
              <path d={ENSEIGNES[suit]} />
            </svg>
          </span>
        );
      })}
    </div>
  );
}
