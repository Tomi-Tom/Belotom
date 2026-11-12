import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useLayoutEffect, useState } from 'react';

import {
  teamOf,
  DEAL_SUMMARY_MS,
  type DealResult,
  type DealView,
  type GameView,
  type RoomView,
  type TeamId,
} from '@belotom/engine';
import { EcranFin, LienArcade } from '@tombp/arcade';

import { ANNOUNCEMENT_MS, NOTICE_MS, SPOTLIGHT_MS, SPRING, Z } from '../anim/tokens.js';
import { capot, defaite, victoire } from '../audio/bruitages.js';
import { suitColor, suitLabel, suitSymbol } from '../lib/cards.js';
import { useStore } from '../lib/store.js';
import { factSentence } from '../store/history.js';
import { IconPause } from './Icons.js';
import { TimerBar } from './TimerBar.js';

/**
 * Durée côté serveur, reprise ici pour situer le remplissage de la barre de
 * pause. Celle du récapitulatif vient du moteur (`DEAL_SUMMARY_MS`).
 */
const PAUSE_TOTAL_MS = 3 * 60_000;

const RESULT_LABELS: Record<DealResult['kind'], string> = {
  'no-bid': 'Personne n’a pris',
  success: 'Contrat réussi',
  fail: 'Dedans !',
  tie: 'Litige',
  'capot-takers': 'Capot !',
  'capot-defense': 'Capot de la défense !',
};

/**
 * Faut-il ouvrir le récapitulatif de cette donne finie ?
 *
 * Une donne blanche n'a rien à compter : le message « Personne n'a pris — on
 * redonne » suffit, et le serveur redonne seul dès qu'il s'est effacé. Un
 * serveur plus ancien, lui, attendait dix secondes ou que chacun clique : on
 * le reconnaît à l'absence de `turnUp`, et on lui garde le récapitulatif, sans
 * lequel la table resterait muette.
 */
export function wantsDealSummary(deal: DealView): boolean {
  if (deal.result?.kind !== 'no-bid') return true;
  return deal.turnUp === undefined;
}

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
  // Le serveur compte `DEAL_SUMMARY_MS` après le ramassage du dernier pli,
  // c'est-à-dire à peu près quand cette fenêtre s'ouvre. Un serveur plus
  // ancien comptait 10 s depuis la fin du pli : la barre part alors pleine
  // au lieu de rester bloquée en tête.
  const [summaryTotal] = useState(() =>
    Math.max(DEAL_SUMMARY_MS, (room.nextDealDeadline ?? 0) - Date.now()),
  );
  const me = room.players.find((player) => player.seat === game.seat);
  const estCapot = result?.kind === 'capot-takers' || result?.kind === 'capot-defense';

  /* Les huit plis : la salle baisse d'un cran et une note grave tombe. Le
     capot est rare au point que beaucoup de joueurs n'en voient pas en une
     soirée — il ne doit pas passer pour une donne comme une autre. */
  useEffect(() => {
    if (estCapot) capot();
  }, [estCapot]);

  if (!result) return null;

  const myTeam = teamOf(game.seat);
  const them = (1 - myTeam) as TeamId;
  const takerName = room.players.find((player) => player.seat === result.taker)?.name;

  return (
    <Backdrop sombre={estCapot}>
      <motion.div
        initial={{ y: 26, opacity: 0, scale: 0.97 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        transition={{ type: 'spring', stiffness: 260, damping: 26 }}
        className="glass w-[min(30rem,92vw)] rounded-3xl p-6"
        /* Une donne chutée se barre à la craie, comme sur l'ardoise : le
           contrat était annoncé, il n'est pas tenu. C'est le seul résultat que
           l'on raye — les autres se marquent. */
        data-chuted={result.kind === 'fail' ? 'true' : 'false'}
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
            taker={result.taker !== null && teamOf(result.taker) === myTeam}
          />
          <TeamCard
            label="Eux"
            accent="var(--color-them)"
            raw={result.raw[them]}
            scored={result.scored[them]}
            total={result.totals[them]}
            tricks={result.tricksWon[them]}
            belote={result.beloteTeam === them}
            taker={result.taker !== null && teamOf(result.taker) === them}
          />
        </div>

        {estCapot && (
          /* Les huit plis empilés devant celui qui les a pris. Ce n'est pas
             l'historique carte par carte — le résumé n'en dispose pas — mais
             la forme du tas, qui est ce qu'on retient d'un capot. */
          <div className="mt-4 flex justify-center" aria-hidden="true">
            <div className="relative h-10 w-16">
              {Array.from({ length: 8 }).map((_, index) => (
                <span
                  key={index}
                  className="absolute inset-x-0 top-0 h-9 rounded-md"
                  style={{
                    background: 'var(--color-surface-3)',
                    border: '1px solid var(--border-strong)',
                    transform: `translate(${index * 2}px, ${index * -2}px)`,
                  }}
                />
              ))}
            </div>
          </div>
        )}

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
              totalMs={summaryTotal}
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
  taker,
}: {
  label: string;
  accent: string;
  raw: number;
  scored: number;
  total: number;
  tricks: number;
  belote: boolean;
  /** Cette équipe avait le contrat : c'est sur elle que la barre se trace. */
  taker: boolean;
}) {
  const shown = useCountUp(scored);
  return (
    <div
      className={`rounded-2xl p-3${taker ? ' team-card--taker' : ''}`}
      style={{ background: 'var(--color-surface-2)' }}
    >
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
 * suive ce qui vient de se passer — assez lentement pour que cela ressemble à
 * une écriture à la craie plutôt qu'à un calcul.
 */
function useCountUp(value: number, duration = 1100): number {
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

/**
 * Écran de fin de partie — le gabarit commun de la collection.
 *
 * Le verdict, le chiffre, les lignes de détail et l'ordre des actions
 * (REJOUER · ARCADE · PARTAGER) appartiennent au paquet : c'est ce qui fait
 * qu'on quitte une table de belote comme on quitte un yams. « Quitter » est
 * propre à cette table — une partie en ligne se quitte, un solitaire non — et
 * vient donc après les trois, comme le contrat le demande.
 */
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
  // Une fois, à l'ouverture de l'écran de fin : la salle applaudit, ou pas.
  useEffect(() => {
    if (won) victoire();
    else defaite();
  }, [won]);
  const mates = room.players.filter(
    (player) => player.seat !== null && teamOf(player.seat) === game.winner,
  );
  const dealHistory = useStore((state) => state.dealHistory);

  return (
    <Backdrop>
      <EcranFin
        id="TBP-001"
        verdict={won ? 'GAGNÉ' : 'PERDU'}
        chiffre={`${game.scores[myTeam]} – ${game.scores[them]}`}
        lignes={[
          `${mates.map((player) => player.name).join(' & ')} l’emporte`,
          `en ${game.dealNumber} donnes`,
          factSentence(dealHistory),
        ]}
        /* Seul l'hôte relance : pour les autres, le bouton disparaît plutôt
           que de rester là sans rien faire. */
        surRejouer={isHost ? onRestart : undefined}
        actions={[{ libelle: 'QUITTER', surClic: onLeave }]}
      >
        {/* La feuille de score, donne par donne : c'est elle qu'on relit en
            rangeant les cartes, et le gabarit commun laisse exprès ce milieu
            au jeu. */}
        {dealHistory.length > 0 && (
          <ol
            className="max-h-40 space-y-1 overflow-y-auto text-left text-xs"
            style={{ color: 'var(--text-mid)' }}
          >
            {dealHistory.map((record) => (
              <li key={record.dealNumber} className="tnum flex justify-between gap-3">
                <span>
                  Donne {record.dealNumber} — {record.taker ?? 'personne n’a pris'}
                </span>
                <span>
                  {record.scored[myTeam]} – {record.scored[them]}
                </span>
              </li>
            ))}
          </ol>
        )}
      </EcranFin>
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
        <IconPause className="mx-auto size-9" />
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

function Backdrop({ children, sombre = false }: { children: React.ReactNode; sombre?: boolean }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="absolute inset-0 grid place-items-center p-4"
      data-capot={sombre ? 'true' : undefined}
      /* La salle baisse d'un cran au capot : c'est la seule fois où le fond
         change de densité, et c'est ce qui fait qu'on lève les yeux. */
      style={{
        zIndex: Z.modals,
        background: sombre ? 'rgb(3 12 10 / 0.82)' : 'rgb(3 12 10 / 0.68)',
      }}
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
  const current = spotlights[spotlights.length - 1];
  const currentId = current?.id ?? null;
  const currentMs = current?.ms;

  // La minuterie suit la pastille affichée, pas la liste : celle-ci est
  // recréée à chaque rendu, et chaque annonce, même un simple message en
  // marge, relançait les 1,4 s (B6 de l'audit des règles).
  useEffect(() => {
    if (currentId === null) return;
    const id = setTimeout(() => dismiss(currentId), currentMs ?? SPOTLIGHT_MS);
    return () => clearTimeout(id);
  }, [currentId, currentMs, dismiss]);

  // Hors du pli : une belote annoncée sur la quatrième carte se posait sur
  // le pli et sur la carte même qu'elle annonce (B7).
  const [top, setTop] = useState<number | null>(null);
  useLayoutEffect(() => {
    if (currentId === null) return;
    setTop(spotlightTop());
  }, [currentId]);

  return (
    <div
      className="pointer-events-none absolute inset-x-0 flex -translate-y-1/2 justify-center"
      style={{ zIndex: Z.bubbles, top: top ?? '38%' }}
      data-spotlight={current ? '' : undefined}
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

/** Hauteur approximative d'une pastille, marge comprise. */
const SPOTLIGHT_HEIGHT = 100;

/**
 * Où centrer la pastille pour ne pas couvrir le pli : sous lui s'il y a la
 * place avant la main, sinon au-dessus, sinon à sa place habituelle. Sans
 * carte sur le tapis (la prise), elle garde le centre.
 */
export function spotlightTop(): number | null {
  if (typeof document === 'undefined') return null;
  if (!document.querySelector('[data-trick-card]')) return null;
  const table = document.querySelector('[data-table-center]')?.getBoundingClientRect();
  if (!table) return null;
  const footer = document.querySelector('footer')?.getBoundingClientRect();
  const floor = footer ? footer.top : innerHeight;
  const below = floor - table.bottom;
  if (below >= SPOTLIGHT_HEIGHT) return table.bottom + below / 2;
  const header = document.querySelector('.felt > header')?.getBoundingClientRect();
  const ceiling = header ? header.bottom : 0;
  const above = table.top - ceiling;
  if (above >= SPOTLIGHT_HEIGHT) return ceiling + above / 2;
  return Math.max(SPOTLIGHT_HEIGHT / 2, ceiling + SPOTLIGHT_HEIGHT / 2);
}

/** Annonces discrètes : éphémères, jamais la seule source. */
export function Announcements() {
  const dismiss = useStore((state) => state.dismissAnnouncement);
  const announcements = useStore((state) => state.announcements).filter(
    (announcement) => announcement.kind === 'toast',
  );

  // Même règle que pour les pastilles : la minuterie suit le dernier
  // message, elle ne repart pas à chaque rendu.
  const lastId = announcements[announcements.length - 1]?.id ?? null;
  const lastMs = announcements[announcements.length - 1]?.ms;
  useEffect(() => {
    if (lastId === null) return;
    const id = setTimeout(() => dismiss(lastId), lastMs ?? ANNOUNCEMENT_MS);
    return () => clearTimeout(id);
  }, [lastId, lastMs, dismiss]);

  return (
    <div
      className="pointer-events-none absolute inset-x-0 top-[30%] flex flex-col items-center gap-2"
      style={{ zIndex: Z.bubbles }}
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
      className="pointer-events-none absolute inset-x-0 bottom-4 flex flex-col items-center gap-2"
      style={{ zIndex: Z.system }}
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
            style={notice.tone === 'error' ? { color: 'var(--color-error)' } : undefined}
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
