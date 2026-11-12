import { motion } from 'motion/react';

import { teamOf, type GameView } from '@belotom/engine';

import { SPRING } from '../anim/tokens.js';
import { useStore } from '../lib/store.js';

interface ScoreboardProps {
  game: GameView;
  compact: boolean;
  /**
   * Écrit à la craie sur l'ardoise du café (la plaque et le pied sont posés
   * par `Hud`) : une ligne par équipe, la partie en gros, la donne à côté.
   */
  ardoise?: boolean;
}

/**
 * Tableau de marque permanent.
 *
 * Deux lignes, parce qu'on suit deux comptes à la fois et qu'on les confond
 * vite : ce que vaut la manche en cours, et où en est la partie. Les avoir
 * côte à côte évite d'avoir à faire l'addition de tête pour savoir si la donne
 * en cours suffit à passer devant.
 */
export function Scoreboard({ game, compact, ardoise = false }: ScoreboardProps) {
  const us = teamOf(game.seat);
  const them = (1 - us) as 0 | 1;
  // Les scores montrés, pas ceux du serveur : ils attendent que le pli soit
  // parti vers son gagnant pour bouger (voir `store.scores`).
  const shown = useStore((state) => state.scores);
  const partie = shown?.game ?? game.scores;
  const donne = shown?.deal ?? game.deal.points;

  if (ardoise) {
    return (
      <section aria-label="Tableau de marque">
        <table>
          <thead>
            <tr>
              <th scope="col">
                <span className="sr-only">Équipe</span>
              </th>
              <th scope="col" className="ardoise__col">
                partie
              </th>
              <th scope="col" className="ardoise__col">
                donne
              </th>
            </tr>
          </thead>
          <tbody>
            {(
              [
                ['Nous', us],
                ['Eux', them],
              ] as const
            ).map(([label, team]) => (
              <tr key={label}>
                <th scope="row" className="ardoise__equipe">
                  {label}
                </th>
                <td className="ardoise__partie">
                  {/* La clé porte la valeur : le chiffre se réécrit quand il change. */}
                  <motion.span
                    key={partie[team]}
                    className="inline-block"
                    initial={{ scale: 1.3, opacity: 0.4 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={SPRING.score}
                  >
                    {partie[team]}
                  </motion.span>
                </td>
                <td className="ardoise__donne">{donne[team]}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {game.litigePot > 0 && (
          <p className="ardoise__litige">
            litige <span className="tnum">{game.litigePot}</span>
          </p>
        )}
      </section>
    );
  }

  return (
    <section
      className={`glass rounded-2xl ${compact ? 'px-3 py-1.5' : 'p-3'}`}
      aria-label="Tableau de marque"
    >
      <table className="w-full border-collapse">
        <thead>
          <tr>
            <th className="w-1/3" />
            <th
              className="pb-1 text-[11px] font-bold tracking-[0.1em]"
              style={{ color: 'var(--color-us)' }}
              scope="col"
            >
              NOUS
            </th>
            <th
              className="pb-1 text-[11px] font-bold tracking-[0.1em]"
              style={{ color: 'var(--color-them)' }}
              scope="col"
            >
              EUX
            </th>
          </tr>
        </thead>
        <tbody>
          <Row
            label="Partie"
            values={[partie[us], partie[them]]}
            size={compact ? 20 : 26}
            animated
          />
          <Row
            label="Donne"
            values={[donne[us], donne[them]]}
            size={compact ? 14 : 17}
            muted
          />
        </tbody>
      </table>

      {!compact && (
        <p className="mt-2 text-center text-[11px]" style={{ color: 'var(--text-lo)' }}>
          partie en <span className="tnum">{game.options.targetScore}</span>
          {game.litigePot > 0 && (
            <>
              {' · '}
              <span style={{ color: 'var(--gold)' }}>
                litige <span className="tnum">{game.litigePot}</span>
              </span>
            </>
          )}
        </p>
      )}
    </section>
  );
}

function Row({
  label,
  values,
  size,
  animated = false,
  muted = false,
}: {
  label: string;
  values: [number, number];
  size: number;
  animated?: boolean;
  muted?: boolean;
}) {
  return (
    <tr>
      <th
        scope="row"
        className="text-left text-[11px] font-semibold"
        style={{ color: 'var(--text-lo)' }}
      >
        {label}
      </th>
      {values.map((value, index) => (
        <td key={index} className="text-center">
          {/* La clé porte la valeur : le chiffre tressaute quand il change. */}
          <motion.span
            key={value}
            initial={animated ? { scale: 1.3 } : false}
            animate={{ scale: 1 }}
            transition={SPRING.score}
            className="tnum block leading-tight font-bold"
            style={{ fontSize: size, color: muted ? 'var(--text-mid)' : 'var(--text-hi)' }}
          >
            {value}
          </motion.span>
        </td>
      ))}
    </tr>
  );
}
