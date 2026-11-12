import { motion } from 'motion/react';

import { type PlayerInfo, type RoomView, type Seat } from '@belotom/engine';

import {
  addBot,
  chooseSeat,
  leaveRoom,
  removeBot,
  shuffleSeats,
  startGame,
  updateOptions,
} from '../lib/actions.js';
import { Z } from '../anim/tokens.js';
import { IconEchange, IconOeil } from '../components/Icons.js';
import { useStore } from '../lib/store.js';
import { OptionsEditor } from './Home.js';

/**
 * La couleur de chaque place, par siège.
 *
 * Les partenaires se font face (0/2 et 1/3) : sur la table vue de dessus, la
 * paire se lit d'un coup d'œil, gauche-droite contre haut-bas. C'est
 * l'information que deux colonnes intitulées « Équipe 1 » et « Équipe 2 »
 * donnaient en texte, et que la disposition donne maintenant en forme.
 */
const ACCENT: Record<Seat, string> = {
  0: 'var(--color-us)',
  1: 'var(--color-them)',
  2: 'var(--color-us)',
  3: 'var(--color-them)',
};

export function Lobby({ room }: { room: RoomView }) {
  const playerId = useStore((state) => state.playerId);
  const pushNotice = useStore((state) => state.pushNotice);
  const me = room.players.find((player) => player.id === playerId);
  const isHost = me?.isHost ?? false;
  const seated = room.players.filter((player) => player.seat !== null).length;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(`${location.origin}/#/t/${room.code}`);
      pushNotice('Lien d’invitation copié');
    } catch {
      pushNotice(`Partagez le code ${room.code}`, 'info');
    }
  };

  return (
    <div className="felt relative min-h-full overflow-auto p-5">
      <motion.main
        initial={{ y: 16, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className="relative mx-auto flex w-[min(46rem,100%)] flex-col gap-5"
        style={{ zIndex: Z.hud }}
      >
        {/* Le code de la table a déménagé au centre du plateau, là où il est
            posé dans la vraie vie : au milieu, entre les quatre places. Le
            bandeau ne garde donc que la sortie. */}
        <header className="flex items-center justify-end gap-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void leaveRoom()}
              className="rounded-xl px-4 py-2.5 text-sm font-semibold transition hover:brightness-125"
              style={{ background: 'var(--color-surface-2)', color: 'var(--text-mid)' }}
            >
              Quitter
            </button>
          </div>
        </header>

        {/*
          La table, vue de dessus. Deux colonnes intitulées « Équipe 1 » et
          « Équipe 2 » étaient une feuille d'inscription ; une croix autour du
          code est la table qu'on va rejoindre — et elle est mécaniquement plus
          courte, donc le bouton de lancement remonte au-dessus de la ligne de
          flottaison sur téléphone.
        */}
        <section
          role="region"
          aria-label="Disposition de la table"
          className="glass relative mx-auto grid w-full max-w-[30rem] grid-cols-[1fr_auto_1fr] items-center justify-items-center gap-3 rounded-3xl p-4"
        >
          <div className="col-start-2 row-start-1 w-full max-w-[15rem]">
            <Place seat={1} room={room} playerId={playerId} isHost={isHost} />
          </div>
          <div className="col-start-1 row-start-2 w-full">
            <Place seat={0} room={room} playerId={playerId} isHost={isHost} />
          </div>
          <div
            className="col-start-2 row-start-2 flex flex-col items-center gap-1 rounded-2xl px-4 py-3"
            style={{ background: 'var(--color-surface-2)' }}
          >
            <p className="text-[10px] font-bold tracking-[0.1em]" style={{ color: 'var(--text-lo)' }}>
              TABLE
            </p>
            <p className="tnum text-2xl font-bold tracking-[0.2em]">{room.code}</p>
            {/* Le plancher du pouce, comme les choix de score de l'accueil :
                le texte reste un lien discret, la cible fait ses 44 px. */}
            <button
              type="button"
              onClick={copyLink}
              className="min-h-11 px-3 text-[11px] underline"
            >
              copier
            </button>
          </div>
          <div className="col-start-3 row-start-2 w-full">
            <Place seat={2} room={room} playerId={playerId} isHost={isHost} />
          </div>
          <div className="col-start-2 row-start-3 w-full max-w-[15rem]">
            <Place seat={3} room={room} playerId={playerId} isHost={isHost} />
          </div>
        </section>

        <section className="glass rounded-3xl p-5">
          <h2
            className="mb-4 text-[11px] font-bold tracking-[0.1em]"
            style={{ color: 'var(--text-lo)' }}
          >
            RÉGLAGES DE LA PARTIE
          </h2>
          <OptionsEditor
            options={room.options}
            onChange={(options) => void updateOptions(options)}
            disabled={!isHost}
          />
          {!isHost && (
            <p className="mt-3 text-xs" style={{ color: 'var(--text-lo)' }}>
              Seul l’hôte peut modifier les réglages.
            </p>
          )}
        </section>

        {room.spectators.length > 0 && (
          <p className="text-center text-xs" style={{ color: 'var(--text-lo)' }}>
            <IconOeil className="inline size-4 align-text-bottom" />{' '}
            {room.spectators.map((watcher) => watcher.name).join(', ')}{' '}
            {room.spectators.length > 1 ? 'regardent' : 'regarde'} — la table est complète, ils
            prendront la place d’un robot s’il y en a un.
          </p>
        )}

        {/*
          Mélanger les équipes est une décision d'hôte, comme les robots et les
          réglages. Le bouton vit à côté du lancement parce que c'est le dernier
          geste avant de commencer : on regarde qui joue avec qui, et on relance
          les dés si la paire ne plaît à personne.
        */}
        {isHost && seated >= 2 && (
          <button
            type="button"
            onClick={() => void shuffleSeats()}
            className="rounded-2xl px-4 py-3 text-sm font-semibold transition hover:brightness-125"
            style={{ background: 'var(--color-surface-3)' }}
          >
            <span className="inline-flex items-center gap-2">
              <IconEchange /> Mélanger les équipes
            </span>
          </button>
        )}

        {isHost ? (
          <button
            type="button"
            onClick={() => void startGame()}
            disabled={seated !== 4}
            className="rounded-2xl px-4 py-4 text-base font-bold text-black transition hover:brightness-110 disabled:opacity-45"
            style={{ background: 'var(--gold)' }}
          >
            {seated === 4 ? 'Lancer la partie' : `En attente de joueurs (${seated}/4)`}
          </button>
        ) : (
          <p className="text-center text-sm" style={{ color: 'var(--text-mid)' }}>
            {seated === 4
              ? 'Tout le monde est là — l’hôte peut lancer la partie.'
              : `En attente de joueurs (${seated}/4)`}
          </p>
        )}
      </motion.main>
    </div>
  );
}

/** Une place de la croix : le siège, sa couleur d'équipe, et qui l'occupe. */
function Place({
  seat,
  room,
  playerId,
  isHost,
}: {
  seat: Seat;
  room: RoomView;
  playerId: string | null;
  isHost: boolean;
}) {
  const player = room.players.find((candidate) => candidate.seat === seat);
  return (
    <SeatRow
      seat={seat}
      accent={ACCENT[seat]}
      player={player}
      isMe={player?.id === playerId}
      isHost={isHost}
    />
  );
}

function SeatRow({
  seat,
  accent,
  player,
  isMe,
  isHost,
}: {
  seat: Seat;
  accent: string;
  player: PlayerInfo | undefined;
  isMe: boolean;
  /** Composer la table — robots compris — revient à l'hôte. */
  isHost: boolean;
}) {
  if (!player) {
    return (
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => void chooseSeat(seat)}
          className="flex flex-1 items-center gap-3 rounded-2xl border border-dashed px-3 py-2.5 text-left text-sm transition hover:brightness-125"
          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-lo)' }}
        >
          <span
            className="grid size-9 place-items-center rounded-full text-xs"
            style={{ background: 'var(--color-surface-2)' }}
          >
            +
          </span>
          S’asseoir ici
        </button>
        {isHost && (
          <button
            type="button"
            onClick={() => void addBot(seat)}
            className="rounded-2xl px-3 py-2.5 text-xs font-semibold transition hover:brightness-125"
            style={{ background: 'var(--color-surface-2)', color: 'var(--text-mid)' }}
            title="Compléter la table avec un robot"
          >
            + Robot
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      className="flex items-center gap-3 rounded-2xl px-3 py-2.5"
      style={{ background: 'var(--color-surface-2)', boxShadow: isMe ? `inset 0 0 0 1px ${accent}` : undefined }}
    >
      <span
        className="grid size-9 place-items-center rounded-full text-xs font-bold"
        style={{ background: 'var(--color-surface-3)', color: accent }}
      >
        {player.name.slice(0, 2).toUpperCase()}
      </span>
      <span className="flex-1 truncate text-sm font-semibold">
        {player.name}
        {isMe && <span style={{ color: 'var(--text-lo)' }}> (vous)</span>}
      </span>
      {player.isBot && (
        <>
          <span className="text-[10px] font-bold" style={{ color: 'var(--text-lo)' }}>
            ROBOT
          </span>
          {isHost && (
            <button
              type="button"
              onClick={() => void removeBot(seat)}
              /* La pastille reste petite — un robot ne se retire pas si souvent
                 qu'il faille un gros bouton — mais la cible fait ses 44 px :
                 le rembourrage négatif étend la zone touchable au-delà du
                 disque, sans écarter la ligne du siège. */
              className="-m-2.5 grid size-11 place-items-center rounded-full text-xs transition hover:brightness-150"
              style={{
                background:
                  'radial-gradient(circle, var(--color-surface-3) 0 0.75rem, transparent 0.75rem)',
                color: 'var(--text-mid)',
              }}
              title="Retirer ce robot"
            >
              ×<span className="sr-only">Retirer le robot</span>
            </button>
          )}
        </>
      )}
      {player.isHost && (
        <span className="text-[10px] font-bold" style={{ color: 'var(--gold)' }}>
          HÔTE
        </span>
      )}
      {player.standIn && (
        <span className="text-[10px] font-bold" style={{ color: 'var(--color-error)' }}>
          REMPLACÉ
        </span>
      )}
      {!player.connected && (
        <span className="text-[10px] font-bold" style={{ color: 'var(--color-error)' }}>
          ABSENT
        </span>
      )}
    </div>
  );
}
