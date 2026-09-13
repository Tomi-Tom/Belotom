import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';

import { teamOf, type DealResult, type GameView, type RoomView, type TeamId } from '@belotom/engine';
import { LienArcade } from '@tombp/arcade';

import { ANNOUNCEMENT_MS, NOTICE_MS, SPOTLIGHT_MS, SPRING } from '../anim/tokens.js';
import { suitColor, suitLabel, suitSymbol } from '../lib/cards.js';
import { useStore } from '../lib/store.js';
import { TimerBar } from './TimerBar.js';

/**
 * Durées côté serveur, reprises ici pour situer le remplissage des barres.
 * Le serveur reste maître de l'échéance : ces valeurs ne servent qu'à savoir
 * quelle part du chemin est déjà parcourue.
 */
const NEXT_DEAL_TOTAL_MS = 10_000;
const PAUSE_TOTAL_MS = 3 * 60_000;

const RESULT_LABELS: Record<DealResult['kind'], string> = {
  'no-bid': 'Personne n’a pris',
  success: 'Contrat réussi',
  fail: 'Dedans !',
  tie: 'Litige',
  'capot-takers': 'Capot !',
  'capot-defense': 'Capot de la défense !',
};

/** Récapitulatif de fin de manche, avec passage automatique à la donne suivante. */
export function DealSummary({
  game,
  room,
  onReady,
}: {
  game: GameView;
  room: RoomView;
  onReady: () => void;
}) {
  const result = game.deal.result;
  const countdown = useCountdown(room.nextDealDeadline);
  const me = room.players.find((player) => player.seat === game.seat);
  if (!result) return null;

  const myTeam = teamOf(game.seat);
  const them = (1 - myTeam) as TeamId;
  const takerName = room.players.find((player) => player.seat === result.taker)?.name;

  return (
    <Backdrop>
      <motion.div
        initial={{ y: 26, opacity: 0, scale: 0.97 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        transition={{ type: 'spring', stiffness: 260, damping: 26 }}
        className="glass w-[min(30rem,92vw)] rounded-3xl p-6"
      >
        <p className="text-[11px] font-bold tracking-[0.1em]" style={{ color: 'var(--text-lo)' }}>
          FIN DE LA DONNE {game.dealNumber}
        </p>
        <h2 className="mt-1 text-2xl font-bold">{RESULT_LABELS[result.kind]}</h2>
        {result.taker !== null && result.trump ? (
          <p className="mt-1 text-sm" style={{ color: 'var(--text-mid)' }}>
            {takerName} a pris à {suitLabel(result.trump)} {suitSymbol(result.trump)}
          </p>
        ) : (
          <p className="mt-1 text-sm" style={{ color: 'var(--text-mid)' }}>
            Les quatre joueurs ont passé deux fois : la donne est annulée et les cartes sont
            redistribuées.
          </p>
        )}

        <div className="mt-5 grid grid-cols-2 gap-3" hidden={result.kind === 'no-bid'}>
          <TeamCard
            label="Nous"
            accent="var(--color-us)"
            raw={result.raw[myTeam]}
            scored={result.scored[myTeam]}
            total={result.totals[myTeam]}
            tricks={result.tricksWon[myTeam]}
            belote={result.beloteTeam === myTeam}
          />
          <TeamCard
            label="Eux"
            accent="var(--color-them)"
            raw={result.raw[them]}
            scored={result.scored[them]}
            total={result.totals[them]}
            tricks={result.tricksWon[them]}
            belote={result.beloteTeam === them}
          />
        </div>

        {result.litigeAdded > 0 && (
          <p className="mt-3 text-xs" style={{ color: 'var(--gold)' }}>
            {result.litigeAdded} points partent en cagnotte : ils iront à l’équipe qui gagnera la
            prochaine donne.
          </p>
        )}
        {result.litigeClaimed > 0 && (
          <p className="mt-3 text-xs" style={{ color: 'var(--gold)' }}>
            Cagnotte de litige encaissée : +{result.litigeClaimed} points.
          </p>
        )}

        <button
          type="button"
          onClick={onReady}
          disabled={me?.readyForNextDeal}
          className="mt-6 w-full rounded-2xl px-4 py-3 text-sm font-bold text-black transition hover:brightness-110 disabled:opacity-60"
          style={{ background: 'var(--gold)' }}
        >
          {me?.readyForNextDeal
            ? `En attente des autres… ${countdown ?? ''}`
            : `Donne suivante ${countdown ? `(${countdown})` : ''}`}
        </button>
        {room.nextDealDeadline !== null && (
          <div className="mt-2">
            <TimerBar
              deadline={room.nextDealDeadline}
              totalMs={NEXT_DEAL_TOTAL_MS}
              accent="var(--gold)"
              label="Temps avant la donne suivante"
            />
          </div>
        )}
      </motion.div>
    </Backdrop>
  );
}

function TeamCard({
  label,
  accent,
  raw,
  scored,
  total,
  tricks,
  belote,
}: {
  label: string;
  accent: string;
  raw: number;
  scored: number;
  total: number;
  tricks: number;
  belote: boolean;
}) {
  const shown = useCountUp(scored);
  return (
    <div className="rounded-2xl p-3" style={{ background: 'var(--color-surface-2)' }}>
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-bold tracking-[0.1em]" style={{ color: accent }}>
          {label.toUpperCase()}
        </span>
        {belote && (
          <span className="text-[10px] font-bold" style={{ color: 'var(--gold)' }}>
            BELOTE
          </span>
        )}
      </div>
      <p className="tnum mt-1 text-3xl font-bold">+{shown}</p>
      {/* `raw` est le total réalisé dans la donne — cartes, dix de der et
          belote comprises — à ne pas confondre avec ce qui est réellement
          marqué au-dessus, qui dépend du barème. */}
      <dl className="mt-2 space-y-0.5 text-[11px]" style={{ color: 'var(--text-lo)' }}>
        <Row label="Réalisé" value={raw} />
        <Row label="Plis" value={tricks} />
        <Row label="Score" value={total} />
      </dl>
    </div>
  );
}

/**
 * Fait défiler un nombre jusqu'à sa valeur.
 *
 * Un score qui apparaît d'un coup se lit comme un fait ; un score qui monte se
 * regarde. À la fin d'une manche, c'est le moment où l'on veut que le joueur
 * suive ce qui vient de se passer.
 */
function useCountUp(value: number, duration = 900): number {
  const [shown, setShown] = useState(0);

  useEffect(() => {
    if (value === 0) {
      setShown(0);
      return;
    }
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const ratio = Math.min(1, (now - start) / duration);
      // Départ franc puis ralentissement : le dernier chiffre se pose.
      setShown(Math.round(value * (1 - (1 - ratio) ** 3)));
      if (ratio < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, duration]);

  return shown;
}

function Row({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex justify-between gap-2">
      <dt>{label}</dt>
      <dd className="tnum">{value}</dd>
    </div>
  );
}

/** Écran de fin de partie. */
export function GameOver({
  game,
  room,
  onRestart,
  onLeave,
  isHost,
}: {
  game: GameView;
  room: RoomView;
  onRestart: () => void;
  onLeave: () => void;
  isHost: boolean;
}) {
  const myTeam = teamOf(game.seat);
  const won = game.winner === myTeam;
  const them = (1 - myTeam) as TeamId;
  const mates = room.players.filter(
    (player) => player.seat !== null && teamOf(player.seat) === game.winner,
  );

  return (
    <Backdrop>
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 240, damping: 20 }}
        className="glass w-[min(28rem,92vw)] rounded-3xl p-7 text-center"
      >
        <motion.p
          initial={{ y: -8, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.15 }}
          className="text-5xl"
          aria-hidden
        >
          {won ? '🏆' : '🃏'}
        </motion.p>
        <h2 className="mt-3 text-3xl font-bold">{won ? 'Victoire !' : 'Défaite'}</h2>
        <p className="mt-1 text-sm" style={{ color: 'var(--text-mid)' }}>
          {mates.map((player) => player.name).join(' & ')} l’emporte
        </p>
        <p className="tnum mt-5 text-4xl font-bold">
          {game.scores[myTeam]} <span style={{ color: 'var(--text-lo)' }}>—</span>{' '}
          {game.scores[them]}
        </p>
        <p className="mt-1 text-xs" style={{ color: 'var(--text-lo)' }}>
          en {game.dealNumber} donnes
        </p>

        <div className="mt-6 flex gap-2">
          <button
            type="button"
            onClick={onLeave}
            className="flex-1 rounded-2xl px-4 py-3 text-sm font-semibold transition hover:brightness-125"
            style={{ background: 'var(--color-surface-3)' }}
          >
            Quitter
          </button>
          {isHost ? (
            <button
              type="button"
              onClick={onRestart}
              className="flex-1 rounded-2xl px-4 py-3 text-sm font-bold text-black transition hover:brightness-110"
              style={{ background: 'var(--gold)' }}
            >
              Revanche
            </button>
          ) : (
            <p className="flex-1 self-center text-xs" style={{ color: 'var(--text-lo)' }}>
              L’hôte peut lancer une revanche.
            </p>
          )}
        </div>

        {/* La partie est finie : c'est le moment où l'on veut pouvoir repartir
            vers un autre jeu sans passer par la barre d'adresse. */}
        <div className="mt-4 flex justify-center">
          <LienArcade id="TBP-001" />
        </div>
      </motion.div>
    </Backdrop>
  );
}

/** Table en pause : quelqu'un s'est absenté, personne ne joue à sa place. */
export function PausedOverlay({
  room,
  isMe,
  onResume,
}: {
  room: RoomView;
  isMe: boolean;
  onResume: () => void;
}) {
  const seconds = useCountdown(room.pauseUntil);
  const who = room.players.find((player) => player.id === room.pausedBy)?.name ?? 'Un joueur';
  const minutes = seconds === null ? null : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

  return (
    <Backdrop>
      <motion.div
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={SPRING.badge}
        className="glass w-[min(24rem,92vw)] rounded-3xl p-7 text-center"
      >
        <p className="text-4xl" aria-hidden>
          ⏸
        </p>
        <h2 className="mt-3 text-2xl font-bold">
          {isMe ? 'Vous vous êtes absenté' : `${who} s’est absenté`}
        </h2>
        <p className="mt-2 text-sm" style={{ color: 'var(--text-mid)' }}>
          La partie attend. Personne ne joue à sa place.
        </p>
        {minutes && (
          <p className="tnum mt-4 text-3xl font-bold" style={{ color: 'var(--gold)' }}>
            {minutes}
          </p>
        )}
        <p className="mt-1 text-xs" style={{ color: 'var(--text-lo)' }}>
          reprise automatique
        </p>
        <div className="mt-3">
          <TimerBar
            deadline={room.pauseUntil}
            totalMs={PAUSE_TOTAL_MS}
            accent="var(--gold)"
            label="Temps avant la reprise automatique"
          />
        </div>
        {isMe && (
          <button
            type="button"
            onClick={onResume}
            className="mt-6 w-full rounded-2xl px-4 py-3 text-sm font-bold text-black transition hover:brightness-110"
            style={{ background: 'var(--gold)' }}
          >
            Je suis de retour
          </button>
        )}

        {/* La table est en pause : c'est le seul autre moment, avec l'accueil
            et la fin, où repartir n'interrompt aucune action. Après le bouton
            de retour, pour que le pouce trouve d'abord celui qui reprend. */}
        <div className="mt-4 flex justify-center">
          <LienArcade id="TBP-001" />
        </div>
      </motion.div>
    </Backdrop>
  );
}

function Backdrop({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="absolute inset-0 z-100 grid place-items-center p-4"
      style={{ background: 'rgb(3 12 10 / 0.68)' }}
    >
      {children}
    </motion.div>
  );
}

/**
 * Annonces majeures : la prise, la belote, le capot.
 *
 * Elles occupent le centre du tapis et y restent le temps qu'on les lise. La
 * file d'affichage retient l'état du jeu pendant ce temps : l'information a
 * lieu d'exister avant que la suite ne s'enchaîne.
 */
export function Spotlights() {
  const announcements = useStore((state) => state.announcements);
  const dismiss = useStore((state) => state.dismissAnnouncement);
  const theme = useStore((state) => state.deckTheme);
  const spotlights = announcements.filter((announcement) => announcement.kind === 'spotlight');

  useEffect(() => {
    if (spotlights.length === 0) return;
    const last = spotlights[spotlights.length - 1]!;
    const id = setTimeout(() => dismiss(last.id), SPOTLIGHT_MS);
    return () => clearTimeout(id);
  }, [spotlights, dismiss]);

  const current = spotlights[spotlights.length - 1];

  return (
    <div
      className="pointer-events-none absolute inset-x-0 top-[38%] z-90 flex justify-center"
      role="status"
      aria-live="polite"
    >
      <AnimatePresence mode="wait">
        {current && (
          <motion.div
            key={current.id}
            initial={{ opacity: 0, scale: 0.86, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 1.04, transition: { duration: 0.28 } }}
            transition={SPRING.spotlight}
            className="glass flex items-center gap-4 rounded-3xl px-6 py-4"
            style={{ boxShadow: '0 0 0 1px var(--gold), 0 24px 60px -20px rgb(0 0 0 / 0.7)' }}
          >
            {current.suit && (
              <motion.span
                initial={{ rotate: -18, scale: 0.6 }}
                animate={{ rotate: 0, scale: 1 }}
                transition={{ ...SPRING.badge, delay: 0.08 }}
                className="grid size-16 place-items-center rounded-2xl bg-white leading-none"
                style={{ color: suitColor(current.suit, theme), fontSize: 44 }}
                aria-hidden
              >
                {suitSymbol(current.suit)}
              </motion.span>
            )}
            <span className="flex flex-col">
              <span className="text-2xl font-bold" style={{ color: 'var(--gold)' }}>
                {current.text}
              </span>
              {current.detail && (
                <span className="text-sm" style={{ color: 'var(--text-mid)' }}>
                  {current.detail}
                </span>
              )}
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Annonces discrètes : éphémères, jamais la seule source. */
export function Announcements() {
  const dismiss = useStore((state) => state.dismissAnnouncement);
  const announcements = useStore((state) => state.announcements).filter(
    (announcement) => announcement.kind === 'toast',
  );

  useEffect(() => {
    if (announcements.length === 0) return;
    const last = announcements[announcements.length - 1]!;
    const id = setTimeout(() => dismiss(last.id), ANNOUNCEMENT_MS);
    return () => clearTimeout(id);
  }, [announcements, dismiss]);

  return (
    <div
      className="pointer-events-none absolute inset-x-0 top-[30%] z-80 flex flex-col items-center gap-2"
      role="status"
      aria-live="polite"
    >
      <AnimatePresence>
        {announcements.map((announcement) => (
          <motion.div
            key={announcement.id}
            initial={{ y: -16, opacity: 0, scale: 0.9 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: -10, opacity: 0, scale: 0.95 }}
            transition={SPRING.badge}
            className="glass rounded-full px-4 py-1.5 text-center"
            style={
              announcement.tone === 'gold'
                ? { boxShadow: 'inset 0 0 0 1px var(--gold)', color: 'var(--gold)' }
                : undefined
            }
          >
            <span className="text-sm font-bold">{announcement.text}</span>
            {announcement.detail && (
              <span className="ml-2 text-xs" style={{ color: 'var(--text-mid)' }}>
                {announcement.detail}
              </span>
            )}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

/** Messages système (erreurs de coup, déconnexions…). */
export function Notices() {
  const notices = useStore((state) => state.notices);
  const dismiss = useStore((state) => state.dismissNotice);

  useEffect(() => {
    if (notices.length === 0) return;
    const first = notices[0]!;
    const id = setTimeout(() => dismiss(first.id), NOTICE_MS);
    return () => clearTimeout(id);
  }, [notices, dismiss]);

  return (
    <div
      className="pointer-events-none absolute inset-x-0 bottom-4 z-110 flex flex-col items-center gap-2"
      role="status"
      aria-live="polite"
    >
      <AnimatePresence>
        {notices.map((notice) => (
          <motion.div
            key={notice.id}
            initial={{ y: 12, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 8, opacity: 0 }}
            className="glass rounded-xl px-3.5 py-2 text-xs font-medium"
            style={notice.tone === 'error' ? { color: 'var(--color-danger)' } : undefined}
          >
            {notice.message}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

function useCountdown(deadline: number | null): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (deadline === null) return;
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [deadline]);
  if (deadline === null) return null;
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}
