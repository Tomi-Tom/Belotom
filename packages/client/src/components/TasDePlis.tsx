import { motion } from 'motion/react';
import { memo } from 'react';

import { teamOf, type CompletedTrick, type Seat, type TeamId } from '@belotom/engine';

import { SPRING, Z } from '../anim/tokens.js';

/** Le désordre d'un tas ramassé à la main : chaque pli posé un peu de travers. */
const BIAIS = [-8, 5, -3, 9, -6, 3, -10, 6];

interface TasDePlisProps {
  /** Les plis de la donne, dans l'ordre (`deal.tricks`). */
  tricks: readonly CompletedTrick[];
  /**
   * Combien de ces plis sont déjà rangés : le tas ne grossit qu'une fois le
   * pli arrivé sur le ticket, pas pendant qu'on le lit au centre.
   */
  shown: number;
  mySeat: Seat;
  /** Largeur d'un dos dans le tas. */
  width: number;
  /** Distance au bord de la case du pli. */
  inset: { x: number; bottom: number };
}

/**
 * Les plis ramassés, devant chaque équipe, comme sur la table du Bistrot.
 *
 * Un dos par pli, posé un peu de travers sur le précédent : on voit qui mène
 * la donne sans compter. Le nôtre à droite, près de soi ; le leur à gauche.
 */
export const TasDePlis = memo(function TasDePlis({
  tricks,
  shown,
  mySeat,
  width,
  inset,
}: TasDePlisProps) {
  const mine = teamOf(mySeat);
  const rangés = tricks.slice(0, shown);
  const count = (team: TeamId) => rangés.filter((trick) => teamOf(trick.winner) === team).length;
  return (
    <>
      <Tas team="eux" n={count((1 - mine) as TeamId)} width={width} style={{ left: inset.x, bottom: inset.bottom }} />
      <Tas team="nous" n={count(mine)} width={width} style={{ right: inset.x, bottom: inset.bottom }} />
    </>
  );
});

function Tas({
  team,
  n,
  width,
  style,
}: {
  team: 'nous' | 'eux';
  n: number;
  width: number;
  style: React.CSSProperties;
}) {
  const label = `${team === 'nous' ? 'Nos plis' : 'Leurs plis'} : ${n}`;
  return (
    <div
      className={`tas tas--${team}`}
      style={{ ...style, zIndex: Z.trickPile }}
      role="img"
      aria-label={label}
      data-plis={n}
    >
      <div className="tas__pile" style={{ width, height: width * 1.42 }}>
        {Array.from({ length: n }, (_, index) => (
          <motion.div
            key={index}
            className="card-back tas__pli"
            style={{ '--card-w': `${width}px` } as React.CSSProperties}
            // Le pli est posé sur le tas : il arrive d'un peu plus haut, un
            // peu plus de travers, et s'y couche.
            initial={{ y: -16, scale: 1.1, opacity: 0, rotate: BIAIS[index % 8]! + 7 }}
            animate={{
              y: -index * 1.6,
              x: index * 0.9,
              scale: 1,
              opacity: 1,
              rotate: BIAIS[index % 8]!,
            }}
            transition={SPRING.deal}
          />
        ))}
      </div>
      <span className="tas__libelle" aria-hidden="true">
        {team === 'nous' ? 'nos plis' : 'leurs plis'} : {n}
      </span>
    </div>
  );
}
