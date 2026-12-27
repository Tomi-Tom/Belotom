import { motion } from 'motion/react';
import { useLayoutEffect, useRef, useState } from 'react';

import { teamOf, type PlayerInfo, type RoomView, type Seat } from '@belotom/engine';
import { BoutonSon } from '@tombp/arcade';

import { SPRING } from '../../anim/tokens.js';
import { publierScene } from '../../decor/scene.js';
import {
  addBot,
  chooseSeat,
  leaveRoom,
  removeBot,
  shuffleSeats,
  startGame,
  updateOptions,
} from '../../lib/actions.js';
import { inviter } from '../../lib/inviter.js';
import { positionOf } from '../../lib/layout.js';
import { useStore } from '../../lib/store.js';
import { OptionsEditor } from '../../screens/Home.js';
import { HelpButton } from '../HelpPanel.js';
import { IconEchange, IconOeil, IconSortie } from '../Icons.js';
import { FeuillePoche } from './FeuillePoche.js';

const SIEGES: readonly Seat[] = [0, 1, 2, 3];

/**
 * Le salon en une main. La table au milieu, ses quatre places sur le bord : on
 * en touche une pour s'y asseoir ou y mettre un robot. En bas, le geste du
 * moment — inviter tant qu'il manque du monde, lancer dès qu'on est quatre.
 */
export function SalonPoche({ room }: { room: RoomView }) {
  const playerId = useStore((state) => state.playerId);
  const moi = room.players.find((player) => player.id === playerId);
  const hote = moi?.isHost ?? false;
  const assis = room.players.filter((player) => player.seat !== null).length;
  const complet = assis === 4;
  const point: Seat = moi?.seat ?? 0;
  const parSiege = (seat: Seat) => room.players.find((player) => player.seat === seat);
  const [place, setPlace] = useState<Seat | null>(null);
  const [reglages, setReglages] = useState(false);

  // Le tapis du décor vient sous la table du salon.
  const table = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const publier = (): void => {
      const b = table.current?.getBoundingClientRect();
      if (!b) return;
      publierScene({ tapis: { x: b.left + 26, y: b.top + 30, w: b.width - 52, h: b.height - 60 }, actif: null });
    };
    publier();
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(publier) : null;
    if (table.current) observer?.observe(table.current);
    return () => {
      observer?.disconnect();
      publierScene({ tapis: null });
    };
  }, []);

  const completer = async (): Promise<void> => {
    for (const seat of SIEGES) if (!parSiege(seat)) await addBot(seat);
  };

  const occupant = place === null ? undefined : parSiege(place);
  /** Une place se touche si l'on peut en faire quelque chose. */
  const touchable = (player: PlayerInfo | undefined): boolean => !player || (player.isBot && hote);

  return (
    <div className="felt salon-poche">
      <header className="salon-poche__barre">
        <button
          type="button"
          onClick={() => void leaveRoom()}
          className="plaque-bouton"
          title="Quitter la table"
          aria-label="Quitter la table"
        >
          <IconSortie />
        </button>
        <button type="button" className="carton-table salon-poche__carton" onClick={() => void inviter(room.code)}>
          <span className="carton-table__titre">table</span>
          <span className="carton-table__code tnum">{room.code}</span>
          <span className="sr-only">Partager le lien de la table</span>
        </button>
        <span className="salon-poche__outils">
          <BoutonSon className="plaque-son shrink-0" />
          <HelpButton />
        </span>
      </header>

      <section ref={table} className="salon-poche__table" role="region" aria-label="Disposition de la table">
        {SIEGES.map((seat) => {
          const player = parSiege(seat);
          const equipe = teamOf(seat) === teamOf(point) ? 'nous' : 'eux';
          const notes = [
            player?.id === playerId ? 'vous' : '',
            player?.isBot ? 'robot' : '',
            player?.isHost ? 'hôte' : '',
            player && !player.connected ? 'absent' : '',
          ].filter(Boolean);
          return (
            <motion.button
              key={seat}
              layout
              type="button"
              className={`place-poche place-poche--${positionOf(seat, point)}`}
              data-libre={player ? undefined : 'true'}
              disabled={!touchable(player)}
              onClick={() => setPlace(seat)}
            >
              {player ? (
                <motion.span
                  key={player.id}
                  className="seat-plaque place-poche__plaque"
                  data-equipe={equipe}
                  aria-hidden="true"
                  initial={{ scale: 1.5, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={SPRING.badge}
                >
                  {player.name.slice(0, 1).toUpperCase()}
                </motion.span>
              ) : (
                <span className="place-poche__plaque place-poche__plaque--libre" data-equipe={equipe} aria-hidden="true">
                  +
                </span>
              )}
              <span className="seat-nom place-poche__nom">{player ? player.name : 'Place libre'}</span>
              <small>
                {notes.length > 0 && `${notes.join(' · ')} · `}
                {equipe === 'nous' ? 'nous' : 'eux'}
              </small>
            </motion.button>
          );
        })}
        <button
          type="button"
          className="salon-poche__reglages craie"
          onClick={() => setReglages(true)}
          aria-label={`Réglages : partie en ${room.options.targetScore}${room.options.forcedJack ? ', valet forcé' : ''}`}
        >
          <small>partie en</small>
          <strong>{room.options.targetScore}</strong>
          <small>{room.options.forcedJack ? 'valet forcé' : hote ? 'changer' : 'points'}</small>
        </button>
      </section>

      <footer className="salon-poche__pied">
        {room.spectators.length > 0 && (
          <p className="salon-poche__dit">
            <IconOeil className="inline size-5 align-text-bottom" />{' '}
            {room.spectators.map((spectateur) => spectateur.name).join(', ')}{' '}
            {room.spectators.length > 1 ? 'regardent' : 'regarde'}.
          </p>
        )}
        {complet ? (
          hote ? (
            <>
              <button type="button" className="carton-bouton" onClick={() => void shuffleSeats()}>
                <IconEchange /> Mélanger les équipes
              </button>
              <button type="button" className="bouton-ocre" onClick={() => void startGame()}>
                Lancer la partie
              </button>
            </>
          ) : (
            <p className="salon-poche__dit" role="status">
              Tout le monde est là : l’hôte peut lancer la partie.
            </p>
          )
        ) : (
          <>
            <p className="salon-poche__dit" role="status">
              {assis} sur 4, on attend du monde.
            </p>
            {hote && (
              <button type="button" className="carton-bouton" onClick={() => void completer()}>
                Compléter avec {4 - assis > 1 ? 'des robots' : 'un robot'}
              </button>
            )}
            <button type="button" className="bouton-ocre" onClick={() => void inviter(room.code)}>
              Inviter des amis
            </button>
          </>
        )}
      </footer>

      <FeuillePoche
        ouverte={place !== null}
        titre={occupant ? occupant.name : 'Cette place est libre'}
        cote="bas"
        onFermer={() => setPlace(null)}
      >
        <div className="salon-poche__choix">
          {place !== null && !occupant && (
            <button
              type="button"
              className="bouton-ocre"
              onClick={() => {
                void chooseSeat(place);
                setPlace(null);
              }}
            >
              S’asseoir ici
            </button>
          )}
          {place !== null && !occupant && hote && (
            <button
              type="button"
              className="carton-bouton"
              onClick={() => {
                void addBot(place);
                setPlace(null);
              }}
            >
              Y mettre un robot
            </button>
          )}
          {place !== null && occupant?.isBot && (
            <button
              type="button"
              className="carton-bouton"
              onClick={() => {
                void removeBot(place);
                setPlace(null);
              }}
            >
              Retirer ce robot
            </button>
          )}
        </div>
      </FeuillePoche>

      <FeuillePoche ouverte={reglages} titre="La partie" cote="bas" onFermer={() => setReglages(false)}>
        <OptionsEditor
          options={room.options}
          onChange={(options) => void updateOptions(options)}
          disabled={!hote}
        />
        {!hote && <p className="ardoise-poche__ligne">Seul l’hôte peut modifier les réglages.</p>}
        <button type="button" className="bouton-ocre" onClick={() => setReglages(false)}>
          C’est bon
        </button>
      </FeuillePoche>
    </div>
  );
}
