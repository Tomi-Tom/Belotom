import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { createPortal } from 'react-dom';

import { suitOf, teamOf, type GameView, type RoomView, type TeamId } from '@belotom/engine';
import { BoutonSon } from '@tombp/arcade';

import { SPRING } from '../../anim/tokens.js';
import { inviter } from '../../lib/inviter.js';
import { rankLabel, suitColor, suitLabel, suitSymbol } from '../../lib/cards.js';
import { progressText } from '../../lib/hud-text.js';
import { useStore } from '../../lib/store.js';
import { HelpPanel, OrdreAtout } from '../HelpPanel.js';
import { IconOeil, IconPause, IconSortie } from '../Icons.js';
import { FeuillePoche } from './FeuillePoche.js';

/**
 * Le bandeau d'ardoise, en haut de l'écran : l'atout, qui l'a pris, le score.
 * Ce qu'on doit savoir à chaque carte, et rien d'autre.
 *
 * Il se touche tout entier : l'ardoise descend, avec le reste — l'avancement,
 * la retourne, l'ordre des cartes, la table, et les commandes qu'on ne veut
 * pas sous le pouce pendant qu'on joue.
 */
export function ArdoisePoche({
  room,
  game,
  onAway,
  onLeave,
}: {
  room: RoomView;
  game: GameView;
  onAway: () => void;
  onLeave: () => void;
}) {
  const theme = useStore((state) => state.deckTheme);
  const montres = useStore((state) => state.scores);
  const [ouverte, setOuverte] = useState(false);
  const [aide, setAide] = useState(false);

  const nous = teamOf(game.seat);
  const eux = (1 - nous) as TeamId;
  const partie = montres?.game ?? game.scores;
  const donne = montres?.deal ?? game.deal.points;
  const { trump } = game.deal;
  const nomDe = (seat: number | null | undefined) => room.players.find((p) => p.seat === seat)?.name;
  const preneur = nomDe(game.deal.taker);
  const retourne = game.deal.turnUp;
  const avancement = progressText({
    dealNumber: game.dealNumber,
    trickNumber: game.deal.trickNumber,
    phase: game.deal.phase,
    targetScore: game.options.targetScore,
    forcedJack: game.options.forcedJack,
  });

  return (
    <header className="bandeau-poche safe-top safe-x">
      <button
        type="button"
        className="bandeau-poche__ardoise craie"
        aria-expanded={ouverte}
        aria-haspopup="dialog"
        onClick={() => setOuverte(true)}
      >
        <span className="bandeau-poche__contrat">
          <span
            className="bandeau-poche__atout"
            style={trump ? { color: suitColor(trump, theme) } : undefined}
            aria-hidden="true"
          >
            {trump ? suitSymbol(trump) : '?'}
          </span>
          <span className="bandeau-poche__preneur">
            <span>{trump ? `Atout ${suitLabel(trump).toLowerCase()}` : 'Enchères'}</span>
            <small>{preneur ? `pris par ${preneur}` : `donne ${game.dealNumber}`}</small>
          </span>
        </span>
        {(
          [
            ['Nous', nous],
            ['Eux', eux],
          ] as const
        ).map(([nom, equipe]) => (
          <span key={nom} className="bandeau-poche__score" data-equipe={nom === 'Nous' ? 'nous' : 'eux'}>
            <small>{nom}</small>
            <span>
              <motion.strong
                key={partie[equipe]}
                initial={{ scale: 1.3 }}
                animate={{ scale: 1 }}
                transition={SPRING.score}
              >
                {partie[equipe]}
              </motion.strong>
              <em aria-label={`${donne[equipe]} dans la donne`}>+{donne[equipe]}</em>
            </span>
          </span>
        ))}
        <span className="bandeau-poche__suite" aria-hidden="true">
          ▾
        </span>
        <span className="sr-only">Ouvrir l’ardoise : score détaillé, aide, quitter la table</span>
      </button>

      <FeuillePoche ouverte={ouverte} titre="L’ardoise" cote="haut" onFermer={() => setOuverte(false)}>
        <table className="ardoise-poche__marque">
          <thead>
            <tr>
              <th scope="col">
                <span className="sr-only">Équipe</span>
              </th>
              <th scope="col">partie</th>
              <th scope="col">donne</th>
            </tr>
          </thead>
          <tbody>
            {(
              [
                ['Nous', nous],
                ['Eux', eux],
              ] as const
            ).map(([nom, equipe]) => (
              <tr key={nom}>
                <th scope="row">
                  <span className="salon__pastille" data-equipe={nom === 'Nous' ? 'nous' : 'eux'} aria-hidden="true" />{' '}
                  {nom}
                </th>
                <td className="tnum">{partie[equipe]}</td>
                <td className="tnum">{donne[equipe]}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="ardoise-poche__ligne">
          {avancement.donne}
          {avancement.pli && ` · ${avancement.pli}`} · {avancement.cible}
          {avancement.valetForce && ` · ${avancement.valetForce}`}
          {game.litigePot > 0 && ` · litige ${game.litigePot}`}
        </p>
        {retourne && retourne.holder !== null && (
          <p className="ardoise-poche__ligne">
            La retourne, {rankLabel(retourne.card)}
            {suitSymbol(suitOf(retourne.card))}, est chez {nomDe(retourne.holder)}.
          </p>
        )}
        <OrdreAtout className="ardoise-poche__ordre" />
        {room.spectators.length > 0 && (
          <p className="ardoise-poche__ligne">
            <IconOeil className="inline size-4 align-text-bottom" />{' '}
            {room.spectators.map((spectateur) => spectateur.name).join(', ')}{' '}
            {room.spectators.length > 1 ? 'regardent' : 'regarde'}.
          </p>
        )}
        <div className="ardoise-poche__commandes">
          <button type="button" className="commande-poche" onClick={() => void inviter(room.code)}>
            <span className="commande-poche__code">{room.code}</span>
            Inviter
          </button>
          <button
            type="button"
            className="commande-poche"
            onClick={() => {
              setOuverte(false);
              setAide(true);
            }}
          >
            <span className="commande-poche__signe" aria-hidden="true">
              ?
            </span>
            Aide
          </button>
          <div className="commande-poche">
            <BoutonSon className="plaque-son" />
            <span aria-hidden="true">Son</span>
          </div>
          {game.status === 'playing' && !room.pausedBy && !game.spectating && (
            <button
              type="button"
              className="commande-poche"
              onClick={() => {
                setOuverte(false);
                onAway();
              }}
            >
              <span className="commande-poche__signe">
                <IconPause />
              </span>
              M’absenter
            </button>
          )}
        </div>
        <button type="button" className="commande-poche commande-poche--sortie" onClick={onLeave}>
          <IconSortie /> Quitter la table
        </button>
      </FeuillePoche>
      {createPortal(
        <AnimatePresence>{aide && <HelpPanel onClose={() => setAide(false)} />}</AnimatePresence>,
        document.body,
      )}
    </header>
  );
}
