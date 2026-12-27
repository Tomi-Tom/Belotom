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
import { factRecord, factSentence } from '../store/history.js';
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

  const chute = result.kind === 'fail';
  const ligne = (team: TeamId) => ({
    raw: result.raw[team],
    scored: result.scored[team],
    total: result.totals[team],
    tricks: result.tricksWon[team],
    belote: result.beloteTeam === team,
    taker: result.taker !== null && teamOf(result.taker) === team,
  });

  return (
    <Backdrop sombre={estCapot}>
      {/* La note de comptoir : le patron la tire de la caisse et la pose sur
          le tapis, le temps qu'on la lise. Elle glisse et se pose ; rien ne
          rebondit, il y a des chiffres à lire. */}
      <motion.div
        initial={{ y: 70, rotate: 4, opacity: 0 }}
        animate={{ y: 0, rotate: -1.2, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 190, damping: 26 }}
        className="ticket-ombre w-[min(27rem,92vw)]"
      >
        <div
          className="ticket note-comptoir"
          data-fenetre="fin-donne"
          role="group"
          aria-labelledby="note-titre"
          /* Une donne chutée se tamponne « DEDANS » : le contrat était
             annoncé, il n'est pas tenu. C'est le seul résultat que l'on
             marque ainsi — les autres s'additionnent. */
          data-chuted={chute ? 'true' : 'false'}
        >
          <p className="note-comptoir__entete">
            <span>Café de la Place</span>
            <span>Donne n° {game.dealNumber}</span>
          </p>
          <h2 id="note-titre" className="note-comptoir__titre">
            {RESULT_LABELS[result.kind]}
          </h2>
          {result.taker !== null && result.trump ? (
            <p className="note-comptoir__sous-titre">
              {takerName} a pris à {suitLabel(result.trump)} {suitSymbol(result.trump)}
            </p>
          ) : (
            <p className="note-comptoir__sous-titre">
              Les quatre joueurs ont passé deux fois : la donne est annulée et les cartes sont
              redistribuées.
            </p>
          )}

          {result.kind !== 'no-bid' && (
            <NoteLignes nous={ligne(myTeam)} eux={ligne(them)} />
          )}

          {estCapot && (
            /* Les huit plis empilés devant celui qui les a pris. Ce n'est pas
               l'historique carte par carte — le résumé n'en dispose pas — mais
               la forme du tas, qui est ce qu'on retient d'un capot. */
            <div className="note-comptoir__capot" aria-hidden="true">
              {Array.from({ length: 8 }).map((_, index) => (
                <span
                  key={index}
                  style={{ transform: `translate(${index * 2}px, ${index * -2}px) rotate(${(index % 3) - 1}deg)` }}
                />
              ))}
            </div>
          )}

          {result.litigeAdded > 0 && (
            <p className="note-comptoir__mention">
              {result.litigeAdded} points partent en cagnotte : ils iront à l’équipe qui gagnera la
              prochaine donne.
            </p>
          )}
          {result.litigeClaimed > 0 && (
            <p className="note-comptoir__mention">
              Cagnotte de litige encaissée : +{result.litigeClaimed} points.
            </p>
          )}

          {chute && (
            <motion.span
              className="note-comptoir__tampon"
              aria-hidden="true"
              initial={{ scale: 1.6, opacity: 0, rotate: -24 }}
              animate={{ scale: 1, opacity: 0.88, rotate: -14 }}
              transition={{ type: 'spring', stiffness: 520, damping: 22, delay: 0.55 }}
            >
              Dedans
            </motion.span>
          )}

          <button
            type="button"
            onClick={onReady}
            disabled={me?.readyForNextDeal}
            className="bouton-ocre note-comptoir__suite"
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
                accent="#6e2328"
                track="rgb(35 28 23 / 0.14)"
                label="Temps avant la donne suivante"
              />
            </div>
          )}
        </div>
      </motion.div>
    </Backdrop>
  );
}

interface LigneEquipe {
  raw: number;
  scored: number;
  total: number;
  tricks: number;
  belote: boolean;
  /** Cette équipe avait le contrat. */
  taker: boolean;
}

/**
 * Le détail de la note, en deux colonnes : ce que chaque équipe a réalisé,
 * ses plis, la belote, puis ce qui est marqué et le total de la partie.
 */
function NoteLignes({ nous, eux }: { nous: LigneEquipe; eux: LigneEquipe }) {
  const marqueNous = useCountUp(nous.scored);
  const marqueEux = useCountUp(eux.scored);
  return (
    <table className="note-comptoir__lignes tnum">
      <thead>
        <tr>
          <th scope="col">
            <span className="sr-only">Ligne</span>
          </th>
          <th scope="col" data-equipe="nous">
            Nous{nous.taker && <span className="note-comptoir__contrat"> · contrat</span>}
          </th>
          <th scope="col" data-equipe="eux">
            Eux{eux.taker && <span className="note-comptoir__contrat"> · contrat</span>}
          </th>
        </tr>
      </thead>
      <tbody>
        {/* `raw` est le total réalisé dans la donne — cartes, dix de der et
            belote comprises — à ne pas confondre avec ce qui est marqué, qui
            dépend du barème. */}
        <tr>
          <th scope="row">Réalisé</th>
          <td>{nous.raw}</td>
          <td>{eux.raw}</td>
        </tr>
        <tr>
          <th scope="row">Plis</th>
          <td>{nous.tricks}</td>
          <td>{eux.tricks}</td>
        </tr>
        {(nous.belote || eux.belote) && (
          <tr>
            <th scope="row">Belote</th>
            <td>{nous.belote ? '✓' : ''}</td>
            <td>{eux.belote ? '✓' : ''}</td>
          </tr>
        )}
        <tr className="note-comptoir__marque">
          <th scope="row">Marqué</th>
          <td>+{marqueNous}</td>
          <td>+{marqueEux}</td>
        </tr>
        <tr className="note-comptoir__total">
          <th scope="row">Score</th>
          <td>{nous.total}</td>
          <td>{eux.total}</td>
        </tr>
      </tbody>
    </table>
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
  const fait = factRecord(dealHistory);

  return (
    <Backdrop>
      {/* L'addition : la feuille de score de la soirée, posée sur une
          soucoupe. Le gabarit commun garde son ordre et ses actions ; c'est
          son habit qui vient du café. */}
      <motion.div
        className="addition-soucoupe"
        initial={{ y: 90, rotate: -5, opacity: 0 }}
        animate={{ y: 0, rotate: 0.8, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 170, damping: 24, delay: 0.1 }}
      >
        <div className="ticket addition-papier" data-fenetre="fin-partie">
          <p className="addition__entete" aria-hidden="true">
            Café de la Place · l’addition
          </p>
          <EcranFin
            id="TBP-001"
            className="addition"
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
            {/* La feuille de score, donne par donne : c'est elle qu'on relit
                en rangeant les cartes, et le gabarit commun laisse exprès ce
                milieu au jeu. La donne du fait saillant est entourée. */}
            {dealHistory.length > 0 && (
              <table className="addition__feuille tnum">
                <caption className="sr-only">Feuille de score, donne par donne</caption>
                <thead>
                  <tr>
                    <th scope="col">Donne</th>
                    <th scope="col">Preneur</th>
                    <th scope="col">Nous</th>
                    <th scope="col">Eux</th>
                  </tr>
                </thead>
                <tbody>
                  {dealHistory.map((record) => {
                    const saillant = fait?.record.dealNumber === record.dealNumber;
                    return (
                      <tr
                        key={record.dealNumber}
                        data-saillant={saillant ? fait.kind : undefined}
                        data-chute={record.result === 'fail' ? 'true' : undefined}
                      >
                        <th scope="row">{record.dealNumber}</th>
                        <td>
                          {record.taker ?? 'personne n’a pris'}
                          {record.trump && (
                            <span className="addition__atout"> {suitSymbol(record.trump)}</span>
                          )}
                          {saillant && (
                            <span className="addition__fait">
                              {fait.kind === 'capot' ? ' capot !' : ' tout a basculé'}
                            </span>
                          )}
                        </td>
                        <td>{record.scored[myTeam]}</td>
                        <td>{record.scored[them]}</td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr>
                    <th scope="row" colSpan={2}>
                      Total
                    </th>
                    <td>{game.scores[myTeam]}</td>
                    <td>{game.scores[them]}</td>
                  </tr>
                </tfoot>
              </table>
            )}
          </EcranFin>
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
      {/* L'ardoise accrochée au mur du café : on la décroche et on la pose
          sur la table, elle balance un peu avant de se tenir. */}
      <motion.div
        initial={{ y: -60, rotate: -7, opacity: 0 }}
        animate={{ y: 0, rotate: 0.8, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 150, damping: 11 }}
        className="menu-ardoise craie ardoise-pause w-[min(25rem,92vw)] text-center"
        data-fenetre="pause"
        role="group"
        aria-labelledby="pause-titre"
      >
        <IconPause className="mx-auto size-8 opacity-80" />
        <h2 id="pause-titre" className="ardoise-pause__titre">
          {isMe ? 'Vous vous êtes absenté' : `${who} s’est absenté`}
        </h2>
        <p className="ardoise-pause__texte">La partie attend. Personne ne joue à sa place.</p>
        {minutes && <p className="ardoise-pause__minutes tnum">{minutes}</p>}
        <p className="ardoise-pause__texte ardoise-pause__petit">reprise automatique</p>
        <div className="mt-2">
          <TimerBar
            deadline={room.pauseUntil}
            totalMs={PAUSE_TOTAL_MS}
            accent="#efe3c8"
            track="rgb(237 230 214 / 0.16)"
            label="Temps avant la reprise automatique"
          />
        </div>
        {isMe && (
          <button type="button" onClick={onResume} className="bouton-ocre mt-5">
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
      className="salle-baisse absolute inset-0 grid place-items-center overflow-y-auto p-4"
      data-capot={sombre ? 'true' : undefined}
      /* Pas de voile : la salle baisse autour de l'objet posé, comme quand
         on se penche sur la table. Au capot, elle baisse d'un cran de plus :
         c'est la seule fois où l'ombre change, et c'est ce qui fait qu'on
         lève les yeux. */
      style={{ zIndex: Z.modals }}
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
      className="annonces pointer-events-none absolute inset-x-0 top-[30%] flex flex-col items-center gap-2"
      style={{ zIndex: Z.bubbles }}
      role="status"
      aria-live="polite"
    >
      <AnimatePresence>
        {announcements.map((announcement) =>
          announcement.objet === 'redonne' ? (
            /* La donne blanche s'écrit à la craie sur la petite ardoise du
               comptoir, posée au milieu du tapis le temps qu'on redonne. */
            <motion.div
              key={announcement.id}
              className="ardoise-redonne"
              data-fenetre="redonne"
              initial={{ y: -22, rotate: -7, scale: 1.08, opacity: 0 }}
              animate={{ y: 0, rotate: -2, scale: 1, opacity: 1 }}
              exit={{ y: 10, rotate: 2, opacity: 0, transition: { duration: 0.2 } }}
              transition={{ type: 'spring', stiffness: 300, damping: 20 }}
            >
              <span className="ardoise-redonne__titre craie" aria-hidden="true">Personne n’a pris</span>
              <span className="ardoise-redonne__suite craie" aria-hidden="true">on redonne</span>
              <span className="sr-only">{announcement.text}</span>
            </motion.div>
          ) : (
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
          ),
        )}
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
      className="notices pointer-events-none absolute inset-x-0 bottom-4 flex flex-col items-center gap-2"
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
