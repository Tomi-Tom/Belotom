import { motion } from 'motion/react';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';

import { teamOf, type PlayerInfo, type RoomView, type Seat, type TeamId } from '@belotom/engine';
import { BoutonSon } from '@tombp/arcade';

import {
  addBot,
  chooseSeat,
  leaveRoom,
  removeBot,
  shuffleSeats,
  startGame,
  updateOptions,
} from '../lib/actions.js';
import { positionOf, type Position } from '../lib/layout.js';
import { SPRING, Z } from '../anim/tokens.js';
import { publierScene, type Rect } from '../decor/scene.js';
import { kScene, tapisDeLaSalle } from '../decor/tapis.js';
import { HelpButton } from '../components/HelpPanel.js';
import { IconEchange, IconOeil, IconSortie } from '../components/Icons.js';
import { useStore } from '../lib/store.js';
import { useTelephone } from '../lib/telephone.js';
import { SalonPoche } from '../components/poche/SalonPoche.js';
import { OptionsEditor } from './Home.js';

/** Sous cette largeur, le salon défile : la table, puis l'ardoise dessous. */
const ETROIT = 900;

type Place = 'bas' | 'gauche' | 'haut' | 'droite';

/** Les places du salon sont celles de la table : on se voit en bas. */
const PLACE: Record<Position, Place> = {
  bottom: 'bas',
  left: 'gauche',
  top: 'haut',
  right: 'droite',
};

/**
 * Le salon et la table partagent leur tapis.
 *
 * Sur ordinateur, le tapis est celui que le décor a posé (`decor/tapis.ts`) :
 * le même qu'à l'accueil, le même qu'à la première donne. Le salon lit sa
 * place et s'installe autour : chaises contre les bords, ardoise et carton
 * dans les coins, comme les objets de la table en partie. Sur un écran
 * étroit, le salon défile ; c'est alors lui qui donne son tapis au décor.
 */
interface Salle {
  etroit: boolean;
  tapis: Rect;
  /** Profondeur d'une chaise vue de dessus, en px. */
  chaise: number;
  /** L'écart entre une chaise poussée et le bord du tapis. */
  ecart: number;
  /** De combien une chaise libre est reculée, côté mur d'en face. */
  reculHaut: number;
  k: number;
}

function mesurerSalle(): Salle {
  const W = window.innerWidth;
  const H = window.innerHeight;
  const etroit = W <= ETROIT;
  const k = kScene(W, H);
  const tapis = tapisDeLaSalle(W, H);
  if (etroit) return { etroit, tapis, chaise: 54, ecart: 4, reculHaut: 10, k: 1 };
  const ecart = 8 * k;
  // Une chaise par place, de la même taille aux trois formats (un dixième de
  // la hauteur) ; celle d'en face tient entre le haut de l'écran et le tapis,
  // quitte à y laisser le bout de son dossier.
  const chaise = Math.max(44, Math.min(H * 0.1, (tapis.y - ecart) / 0.92));
  return { etroit, tapis, chaise, ecart, reculHaut: chaise * 0.12, k };
}

function useSalle(): Salle {
  const [salle, setSalle] = useState(mesurerSalle);
  useEffect(() => {
    const surTaille = () => setSalle(mesurerSalle());
    window.addEventListener('resize', surTaille);
    return () => window.removeEventListener('resize', surTaille);
  }, []);
  return salle;
}

/**
 * Le salon : la table du Bistrot vue de dessus, avant la première donne.
 *
 * Le tapis est déjà là, à sa place de partie. Autour, quatre chaises aux
 * places des sièges de la table, chacune avec la plaque émaillée de son
 * joueur ; une chaise libre attend reculée, un carton « S'asseoir ici »
 * dessus. Dans les coins, les objets que la partie gardera : l'ardoise en haut
 * à gauche (les équipes, bientôt le score), le carton de la table en haut à
 * droite à côté de la plaque de sortie, et l'ardoise des réglages en bas à
 * gauche. Au milieu du tapis, le paquet et le geste qui lance la partie.
 */
export function Lobby({ room }: { room: RoomView }) {
  return useTelephone() ? <SalonPoche room={room} /> : <SalonBureau room={room} />;
}

function SalonBureau({ room }: { room: RoomView }) {
  const playerId = useStore((state) => state.playerId);
  const pushNotice = useStore((state) => state.pushNotice);
  const me = room.players.find((player) => player.id === playerId);
  const isHost = me?.isHost ?? false;
  const seated = room.players.filter((player) => player.seat !== null).length;
  const salle = useSalle();

  /* Écran étroit : le salon défile et c'est lui qui dit où est le tapis. Sur
     ordinateur, il ne publie rien : le décor a déjà posé le tapis de la
     partie, et le salon se range autour. */
  const tapis = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!salle.etroit) return;
    const element = tapis.current;
    if (!element) return;
    const publier = () => {
      const b = element.getBoundingClientRect();
      publierScene({ tapis: { x: b.left, y: b.top, w: b.width, h: b.height }, actif: null });
    };
    publier();
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(publier) : null;
    observer?.observe(element);
    return () => {
      observer?.disconnect();
      publierScene({ tapis: null });
    };
  }, [salle.etroit]);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(`${location.origin}/#/t/${room.code}`);
      pushNotice('Lien d’invitation copié');
    } catch {
      pushNotice(`Partagez le code ${room.code}`, 'info');
    }
  };

  const bySeat = (seat: Seat) => room.players.find((player) => player.seat === seat);
  /* On se voit en bas, comme à table ; sans place, on regarde depuis le
     siège 0. Les couleurs d'équipe se lisent depuis sa place : l'ocre pour
     la sienne, la cerise pour l'autre. */
  const pointDeVue: Seat = me?.seat ?? 0;
  const monEquipe: TeamId = teamOf(pointDeVue);
  const assis = me?.seat != null;
  const equipeDe = (seat: Seat): 'nous' | 'eux' => (teamOf(seat) === monEquipe ? 'nous' : 'eux');
  /* Les deux équipes, la sienne d'abord, et soi en tête de la sienne. */
  const equipes = ([monEquipe, (1 - monEquipe) as TeamId] as TeamId[]).map((team) => ({
    team,
    cote: team === monEquipe ? ('nous' as const) : ('eux' as const),
    sieges: ([0, 1, 2, 3] as Seat[])
      .filter((seat) => teamOf(seat) === team)
      .sort((a, b) => (a === pointDeVue ? -1 : b === pointDeVue ? 1 : a - b)),
  }));
  const titreEquipe = (cote: 'nous' | 'eux', index: number) =>
    assis ? (cote === 'nous' ? 'Nous' : 'Eux') : `Équipe ${index + 1}`;

  const T = salle.tapis;
  const variables = {
    '--tx': `${T.x}px`,
    '--ty': `${T.y}px`,
    '--tw': `${T.w}px`,
    '--th': `${T.h}px`,
    '--chaise': `${salle.chaise}px`,
    '--ecart': `${salle.ecart}px`,
  } as CSSProperties;

  return (
    <div className="felt salon relative h-full" data-etroit={salle.etroit ? 'true' : undefined} style={variables}>
      {/* Le coin droit, comme à table : le carton de la table, puis les plaques. */}
      <div className="salon__coin salon__coin--droite" style={{ zIndex: Z.hud }}>
        <motion.div
          className="carton-table salon__carton"
          initial={{ y: -12, rotate: -7, opacity: 0 }}
          animate={{ y: 0, rotate: -2, opacity: 1 }}
          transition={{ ...SPRING.badge, delay: 0.1 }}
        >
          <span className="carton-table__titre">table</span>
          <span className="carton-table__code salon__code tnum">{room.code}</span>
          {/* Le plancher du pouce : le texte reste un lien discret, la
              cible fait ses 44 px. */}
          <button type="button" onClick={copyLink} className="salon__copier min-h-11 px-2">
            copier le lien
          </button>
        </motion.div>
        {/* Les mêmes plaques émaillées qu'à table, dans le même ordre. */}
        <div className="flex shrink-0 items-center gap-2">
          <BoutonSon className="plaque-son shrink-0" />
          <HelpButton />
          <button
            type="button"
            onClick={() => void leaveRoom()}
            className="plaque-bouton text-base"
            title="Quitter la table"
          >
            <IconSortie />
            <span className="sr-only">Quitter</span>
          </button>
        </div>
      </div>

      {/* L'ardoise du soir, là où la partie écrira le score : qui joue avec qui. */}
      <motion.aside
        className="menu-ardoise craie salon__ardoise"
        style={{ zIndex: Z.hud }}
        initial={{ x: -30, rotate: -3, opacity: 0 }}
        animate={{ x: 0, rotate: -1.2, opacity: 1 }}
        transition={SPRING.spotlight}
        aria-label="Ardoise des inscrits"
      >
        <p className="menu-ardoise__jour">Ce soir, à table</p>
        <div className="salon__equipes" aria-label={`${seated} joueurs sur 4`} role="group">
          {equipes.map(({ team, cote, sieges }, index) => (
            <div key={team} className="salon__equipe" data-equipe={cote}>
              <p className="salon__equipe-titre">
                <span className="salon__pastille" data-equipe={cote} aria-hidden="true" />
                {titreEquipe(cote, index)}
              </p>
              <ul className="salon__inscrits">
                {sieges.map((seat) => {
                  const player = bySeat(seat);
                  return (
                    <li key={seat} data-libre={player ? undefined : 'true'}>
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
              </ul>
            </div>
          ))}
        </div>
        <p className="salon__compte">
          {seated === 4 ? 'Complet : on peut jouer.' : `${seated} sur 4, on attend du monde.`}
        </p>
      </motion.aside>

      {/*
        La table, vue de dessus. Les places sont celles de la partie : on se
        voit en bas, son partenaire en face, les adversaires de part et
        d'autre — la paire se lit d'un coup d'œil, haut-bas contre
        gauche-droite.
      */}
      <section role="region" aria-label="Disposition de la table" className="salon__table">
        <div ref={tapis} className="salon__tapis" aria-hidden="true" />
        {([0, 1, 2, 3] as Seat[]).map((seat) => (
          <Chaise
            key={seat}
            seat={seat}
            place={PLACE[positionOf(seat, pointDeVue)]}
            player={bySeat(seat)}
            isMe={bySeat(seat)?.id === playerId}
            isHost={isHost}
            equipe={equipeDe(seat)}
            salle={salle}
          />
        ))}
      </section>

      {/* Au milieu du tapis : le paquet, prêt à être donné, et le geste qui lance. */}
      <div className="salon__centre" style={{ zIndex: Z.hud }}>
        <div className="salon__paquet" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <img
              key={i}
              src="/cards/bistrot/back.svg"
              alt=""
              style={{ transform: `translate(${i * 1.2}px, ${-i * 1.6}px) rotate(${-6 + i * 0.8}deg)` }}
            />
          ))}
        </div>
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
            <button type="button" onClick={() => void shuffleSeats()} className="carton-bouton salon__melanger">
              <span className="inline-flex items-center gap-2">
                <IconEchange /> Mélanger les équipes
              </span>
            </button>
          )}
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

      {/* L'ardoise des réglages, en bas à gauche : la partie en combien, le valet. */}
      <motion.aside
        className="menu-ardoise craie salon__reglages"
        style={{ zIndex: Z.hud }}
        initial={{ x: -30, rotate: 2, opacity: 0 }}
        animate={{ x: 0, rotate: 0.8, opacity: 1 }}
        transition={{ ...SPRING.spotlight, delay: 0.08 }}
        aria-label="Réglages de la partie"
      >
        <OptionsEditor
          options={room.options}
          onChange={(options) => void updateOptions(options)}
          disabled={!isHost}
        />
        {!isHost && <p className="salon__note mt-2">Seul l’hôte peut modifier les réglages.</p>}
      </motion.aside>
    </div>
  );
}

/** Le dossier est toujours du côté du mur : la chaise regarde le tapis. */
const ANGLE: Record<Place, number> = { haut: 0, droite: 90, bas: 180, gauche: -90 };

/**
 * Une chaise de bistrot autour de la table, vue de dessus : l'assise cannée
 * cerclée de bois courbé, le dossier en arceau du côté du mur.
 *
 * Libre, elle est reculée et de travers, dans la pénombre, ses cartons à côté.
 * Occupée, elle glisse contre la table et la plaque émaillée de son joueur se
 * pose sur l'assise — la même que celle de son siège en partie ; son nom est
 * posé à côté, sur le bois, jamais sur le tapis.
 */
function Chaise({
  seat,
  place,
  player,
  isMe,
  isHost,
  equipe,
  salle,
}: {
  seat: Seat;
  place: Place;
  player: PlayerInfo | undefined;
  isMe: boolean;
  /** Composer la table — robots compris — revient à l'hôte. */
  isHost: boolean;
  equipe: 'nous' | 'eux';
  salle: Salle;
}) {
  // Sur un écran étroit, la chaise ne recule presque pas : le bord est tout près.
  const recul = salle.etroit ? 4 : salle.chaise * 0.24;
  const reculee = {
    haut: { x: 8, y: -salle.reculHaut, rotate: 5 },
    bas: { x: -8, y: recul, rotate: -4 },
    gauche: { x: -recul, y: 6, rotate: -6 },
    droite: { x: recul, y: -6, rotate: 6 },
  }[place];
  return (
    <motion.div
      layout
      className={`chaise chaise--${place}`}
      data-libre={player ? undefined : 'true'}
      data-moi={isMe ? 'true' : undefined}
      initial={false}
      animate={player ? { x: 0, y: 0, rotate: 0 } : reculee}
      transition={SPRING.flight}
    >
      <span className="chaise__bois" aria-hidden="true" style={{ '--angle': `${ANGLE[place]}deg` } as CSSProperties}>
        <span className="chaise__ombre" />
        <span className="chaise__assise" />
        <span className="chaise__dossier" />
      </span>

      {player ? (
        <motion.div
          key={player.id}
          className="chaise__contenu"
          initial={{ y: -14, scale: 1.12, opacity: 0 }}
          animate={{ y: 0, scale: 1, opacity: 1 }}
          transition={SPRING.badge}
        >
          {/* Sur l'assise, la plaque émaillée du siège de la table. */}
          <span
            className="seat-plaque chaise__plaque grid place-items-center"
            data-equipe={equipe}
            aria-hidden="true"
          >
            {player.name.slice(0, 1).toUpperCase()}
          </span>
          <span className="chaise__cote">
            <span className="seat-nom chaise__nom">{player.name}</span>
            <span className="seat-etiquette chaise__notes">
              {[isMe && 'vous', player.isBot && 'robot', player.isHost && 'hôte'].filter(Boolean).join(' · ')}
              {player.standIn && <span className="chaise__alerte"> remplacé</span>}
              {!player.connected && <span className="chaise__alerte"> absent</span>}
            </span>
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
        <div className="chaise__contenu chaise__contenu--libre">
          {/* À côté de la chaise vide, les cartons : la place est à prendre. */}
          <span className="chaise__cote">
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
          </span>
        </div>
      )}
    </motion.div>
  );
}
