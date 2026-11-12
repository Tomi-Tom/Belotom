import { motion } from 'motion/react';
import { useEffect, useRef } from 'react';

import { teamOf, type PlayerInfo, type RoomView, type Seat } from '@belotom/engine';

import {
  addBot,
  chooseSeat,
  leaveRoom,
  removeBot,
  shuffleSeats,
  startGame,
  updateOptions,
} from '../lib/actions.js';
import { SPRING, Z } from '../anim/tokens.js';
import { publierScene } from '../decor/scene.js';
import { IconEchange, IconOeil } from '../components/Icons.js';
import { useStore } from '../lib/store.js';
import { OptionsEditor } from './Home.js';

/**
 * Où s'assoit chaque siège autour de la table vue de dessus.
 *
 * Les partenaires se font face (0/2 et 1/3) : la paire se lit d'un coup
 * d'œil, gauche-droite contre haut-bas. C'est l'information que deux colonnes
 * intitulées « Équipe 1 » et « Équipe 2 » donnaient en texte, et que la
 * disposition donne en forme.
 */
const PLACE: Record<Seat, 'gauche' | 'haut' | 'droite' | 'bas'> = {
  0: 'gauche',
  1: 'haut',
  2: 'droite',
  3: 'bas',
};

/** Une chaise vide est reculée de la table, dans le sens de son dossier. */
const RECUL: Record<(typeof PLACE)[Seat], { x: number; y: number; rotate: number }> = {
  gauche: { x: -14, y: 8, rotate: -7 },
  haut: { x: 10, y: -20, rotate: 5 },
  droite: { x: 14, y: -6, rotate: 6 },
  bas: { x: -8, y: 20, rotate: -4 },
};

/**
 * Le salon : la table du Bistrot vue de dessus, avant la première donne.
 *
 * Quatre chaises autour du tapis. Une chaise libre est reculée, de travers,
 * avec un carton « S'asseoir ici » posé dessus ; quand quelqu'un s'assoit, elle
 * se rapproche de la table et sa plaque émaillée se pose. Au centre du tapis,
 * le carton de la table porte le code à donner aux amis. À gauche, l'ardoise
 * du soir : les inscrits à la craie, et les réglages de la partie.
 */
export function Lobby({ room }: { room: RoomView }) {
  const playerId = useStore((state) => state.playerId);
  const pushNotice = useStore((state) => state.pushNotice);
  const me = room.players.find((player) => player.id === playerId);
  const isHost = me?.isHost ?? false;
  const seated = room.players.filter((player) => player.seat !== null).length;

  /* Le décor pose son tapis sous la table du salon, comme sous le pli en
     partie : la scène est la même, on la voit seulement avant la donne. */
  const tapis = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = tapis.current;
    if (!element) return;
    const publier = () => {
      const b = element.getBoundingClientRect();
      publierScene({ pli: { x: b.left, y: b.top, w: b.width, h: b.height }, actif: null });
    };
    publier();
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(publier) : null;
    observer?.observe(element);
    window.addEventListener('resize', publier);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', publier);
      publierScene({ pli: null });
    };
  }, []);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(`${location.origin}/#/t/${room.code}`);
      pushNotice('Lien d’invitation copié');
    } catch {
      pushNotice(`Partagez le code ${room.code}`, 'info');
    }
  };

  const bySeat = (seat: Seat) => room.players.find((player) => player.seat === seat);
  /* Les couleurs d'équipe se lisent depuis sa place, comme à table : l'ocre
     pour la sienne, la cerise pour l'autre. Sans place, l'équipe du siège 0
     prend l'ocre. */
  const monEquipe = me?.seat != null ? teamOf(me.seat) : 0;
  const equipeDe = (seat: Seat): 'nous' | 'eux' => (teamOf(seat) === monEquipe ? 'nous' : 'eux');

  return (
    <div className="felt salon relative min-h-full overflow-auto">
      <div className="salon__sortie" style={{ zIndex: Z.hud }}>
        <button type="button" onClick={() => void leaveRoom()} className="carton-bouton">
          Quitter
        </button>
      </div>

      <div className="salon__cadre" style={{ zIndex: Z.hud }}>
        {/* L'ardoise du soir : qui est inscrit, et pour combien de points. */}
        <motion.aside
          className="menu-ardoise craie salon__ardoise"
          initial={{ x: -40, rotate: -3, opacity: 0 }}
          animate={{ x: 0, rotate: 0.8, opacity: 1 }}
          transition={SPRING.spotlight}
          aria-label="Ardoise des inscrits"
        >
          <p className="menu-ardoise__jour">Ce soir, à la table</p>
          <ol className="salon__inscrits" aria-label={`${seated} joueurs sur 4`}>
            {([0, 1, 2, 3] as Seat[]).map((seat) => {
              const player = bySeat(seat);
              return (
                <li key={seat} data-libre={player ? undefined : 'true'}>
                  <span className="salon__pastille" data-equipe={equipeDe(seat)} aria-hidden="true" />
                  {player ? (
                    <>
                      {player.name}
                      {player.id === playerId && <span className="salon__note"> (vous)</span>}
                      {player.isBot && <span className="salon__note">, robot</span>}
                      {player.isHost && <span className="salon__note">, l’hôte</span>}
                    </>
                  ) : (
                    <span className="salon__note">place libre</span>
                  )}
                </li>
              );
            })}
          </ol>
          <p className="salon__compte">
            {seated === 4 ? 'Complet : on peut jouer.' : `${seated} sur 4, on attend du monde.`}
          </p>

          <div className="salon__reglages">
            <OptionsEditor
              options={room.options}
              onChange={(options) => void updateOptions(options)}
              disabled={!isHost}
            />
            {!isHost && <p className="salon__note mt-2">Seul l’hôte peut modifier les réglages.</p>}
          </div>
        </motion.aside>

        <div className="salon__scene">
          {/*
            La table, vue de dessus. Deux colonnes intitulées « Équipe 1 » et
            « Équipe 2 » étaient une feuille d'inscription ; quatre chaises
            autour du tapis sont la table qu'on va rejoindre.
          */}
          <section role="region" aria-label="Disposition de la table" className="salon__table">
            <div ref={tapis} className="salon__tapis">
              <motion.div
                className="carton-table salon__carton"
                initial={{ y: -14, rotate: -8, opacity: 0 }}
                animate={{ y: 0, rotate: -2, opacity: 1 }}
                transition={{ ...SPRING.badge, delay: 0.15 }}
              >
                <span className="carton-table__titre">table</span>
                <span className="carton-table__code salon__code tnum">{room.code}</span>
                {/* Le plancher du pouce : le texte reste un lien discret, la
                    cible fait ses 44 px. */}
                <button type="button" onClick={copyLink} className="salon__copier min-h-11 px-3">
                  copier le lien
                </button>
              </motion.div>
              <div className="salon__paquet" aria-hidden="true">
                {[0, 1, 2].map((i) => (
                  <img
                    key={i}
                    src="/cards/bistrot/back.svg"
                    alt=""
                    style={{ transform: `translate(${i * 1.2}px, ${-i * 1.6}px) rotate(${8 + i * 0.8}deg)` }}
                  />
                ))}
              </div>
            </div>
            {([0, 1, 2, 3] as Seat[]).map((seat) => (
              <Chaise
                key={seat}
                seat={seat}
                player={bySeat(seat)}
                isMe={bySeat(seat)?.id === playerId}
                isHost={isHost}
                equipe={equipeDe(seat)}
              />
            ))}
          </section>

          <div className="salon__actions">
            {isHost ? (
              <button
                type="button"
                onClick={() => void startGame()}
                disabled={seated !== 4}
                className="bouton-ocre salon__lancer"
              >
                {seated === 4 ? 'Lancer la partie' : `En attente de joueurs (${seated}/4)`}
              </button>
            ) : (
              <p className="salon__attente" role="status">
                {seated === 4
                  ? 'Tout le monde est là — l’hôte peut lancer la partie.'
                  : `En attente de joueurs (${seated}/4)`}
              </p>
            )}
            {/* Le dernier geste avant de commencer : on regarde qui joue avec
                qui, et on rebat les places si la paire ne plaît à personne. */}
            {isHost && seated >= 2 && (
              <button type="button" onClick={() => void shuffleSeats()} className="carton-bouton">
                <span className="inline-flex items-center gap-2">
                  <IconEchange /> Mélanger les équipes
                </span>
              </button>
            )}
          </div>

          {room.spectators.length > 0 && (
            <p className="salon__spectateurs">
              <IconOeil className="inline size-4 align-text-bottom" />{' '}
              {room.spectators.map((watcher) => watcher.name).join(', ')}{' '}
              {room.spectators.length > 1 ? 'regardent' : 'regarde'} — la table est complète, ils
              prendront la place d’un robot s’il y en a un.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Une chaise autour de la table.
 *
 * Libre, elle est reculée et de travers, un carton posé dessus. Occupée, elle
 * glisse contre la table et la plaque émaillée de son joueur s'y pose.
 */
function Chaise({
  seat,
  player,
  isMe,
  isHost,
  equipe,
}: {
  seat: Seat;
  player: PlayerInfo | undefined;
  isMe: boolean;
  /** Composer la table — robots compris — revient à l'hôte. */
  isHost: boolean;
  equipe: 'nous' | 'eux';
}) {
  const place = PLACE[seat];
  const recul = RECUL[place];
  return (
    <motion.div
      className={`chaise chaise--${place}`}
      data-libre={player ? undefined : 'true'}
      data-moi={isMe ? 'true' : undefined}
      initial={false}
      animate={player ? { x: 0, y: 0, rotate: 0 } : recul}
      transition={SPRING.flight}
    >
      <span className="chaise__bois" aria-hidden="true">
        <span className="chaise__dossier" />
        <span className="chaise__assise" />
      </span>

      {player ? (
        <motion.div
          key={player.id}
          className="chaise__joueur"
          initial={{ y: -18, scale: 1.12, opacity: 0 }}
          animate={{ y: 0, scale: 1, opacity: 1 }}
          transition={SPRING.badge}
        >
          <span
            className="seat-plaque chaise__plaque grid place-items-center"
            data-equipe={equipe}
            aria-hidden="true"
          >
            {player.name.slice(0, 1).toUpperCase()}
          </span>
          <span className="seat-nom chaise__nom">
            {player.name}
          </span>
          <span className="chaise__notes">
            {isMe && <span>vous</span>}
            {player.isBot && <span>robot</span>}
            {player.isHost && <span>hôte</span>}
            {player.standIn && <span className="chaise__alerte">remplacé</span>}
            {!player.connected && <span className="chaise__alerte">absent</span>}
          </span>
          {player.isBot && isHost && (
            <button
              type="button"
              onClick={() => void removeBot(seat)}
              className="chaise__retirer"
              title="Retirer ce robot"
            >
              <span aria-hidden="true">×</span>
              <span className="sr-only">Retirer le robot</span>
            </button>
          )}
        </motion.div>
      ) : (
        <div className="chaise__libre">
          <button type="button" onClick={() => void chooseSeat(seat)} className="carton-bouton chaise__asseoir">
            S’asseoir ici
          </button>
          {isHost && (
            <button
              type="button"
              onClick={() => void addBot(seat)}
              className="carton-bouton carton-bouton--petit"
              title="Compléter la table avec un robot"
            >
              + Robot
            </button>
          )}
        </div>
      )}
    </motion.div>
  );
}
