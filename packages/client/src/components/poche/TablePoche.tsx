import { AnimatePresence } from 'motion/react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

import { nextSeat, suitOf, type Card as CardId, type RoomView, type Seat, type Suit } from '@belotom/engine';

import { anchorOf, type Anchor } from '../../anim/flight.js';
import { Z } from '../../anim/tokens.js';
import { useAmbianceDeSalle } from '../../audio/ambiance.js';
import { publierScene } from '../../decor/scene.js';
import {
  bid,
  leaveRoom,
  playCard,
  readyForNextDeal,
  rematch,
  setAway,
  takeSeat,
} from '../../lib/actions.js';
import { useElementSize } from '../../lib/layout.js';
import { refusalReason } from '../../lib/refusal.js';
import { useStore } from '../../lib/store.js';
import { Complement } from '../Complement.js';
import { LastTrick, LastTrickDrop } from '../LastTrick.js';
import { DealSummary, GameOver, PausedOverlay, wantsDealSummary } from '../Overlays.js';
import { TableCries } from '../TableCries.js';
import { TrickArea } from '../TrickArea.js';
import { ActionPoche } from './ActionPoche.js';
import { ArdoisePoche } from './ArdoisePoche.js';
import { EncheresPoche } from './EncheresPoche.js';
import { MainPoche } from './MainPoche.js';
import { mesuresPoche, RAPPORT, type MesuresPoche } from './placement.js';
import { SiegePoche } from './SiegePoche.js';

/** Le geste a été fait une fois : on ne l'explique plus. */
const CLE_GESTE = 'belotom.geste.pousser';

function gesteConnu(): boolean {
  try {
    return localStorage.getItem(CLE_GESTE) === '1';
  } catch {
    return false;
  }
}

function useMesuresPoche(): MesuresPoche {
  const [mesures, setMesures] = useState(() => mesuresPoche(innerWidth, innerHeight));
  useEffect(() => {
    const surTaille = () => setMesures(mesuresPoche(innerWidth, innerHeight));
    window.addEventListener('resize', surTaille);
    return () => window.removeEventListener('resize', surTaille);
  }, []);
  return mesures;
}

/**
 * La table tenue en main.
 *
 * Trois étages, et le tapis prend tout ce qui reste : en haut un bandeau
 * d'ardoise (atout, preneur, score) ; au milieu le tapis, avec le pli en grand
 * et les trois joueurs sur son bord ; en bas la ligne d'action et la main, sous
 * le pouce. Le reste — dernier pli, détail du score, commandes — se consulte
 * d'un appui.
 */
export function TablePoche({ room }: { room: RoomView }) {
  useAmbianceDeSalle();
  const game = useStore((state) => state.game);
  const heldTrick = useStore((state) => state.heldTrick);
  const trickPhase = useStore((state) => state.trickPhase);
  const dernierPli = useStore((state) => state.displayedLastTrick);
  const dealKey = useStore((state) => state.dealKey);
  const playerId = useStore((state) => state.playerId);
  const syncing = useStore((state) => state.syncing);
  const dealing = useStore((state) => state.dealing);
  const pushNotice = useStore((state) => state.pushNotice);
  const mesures = useMesuresPoche();
  const [caseRef, tailleCase] = useElementSize<HTMLDivElement>();
  const tapis = useRef<HTMLElement>(null);
  const pied = useRef<HTMLElement>(null);
  const [couleur, setCouleur] = useState<Suit | null>(null);
  const [levee, setLevee] = useState<CardId | null>(null);
  const [voirPli, setVoirPli] = useState(false);
  const [apprend, setApprend] = useState(() => !gesteConnu());
  const [recus, setRecus] = useState(0);

  const tour = game && game.deal.phase !== 'over' ? game.deal.turn : null;

  // Le décor pose son tapis sur toute la zone de jeu, la lampe suit le tour.
  useLayoutEffect(() => {
    const zone = tapis.current?.getBoundingClientRect();
    if (zone) publierScene({ tapis: { x: zone.left + 5, y: zone.top + 3, w: zone.width - 10, h: zone.height - 6 } });
    const siege = tour === null ? null : document.querySelector(`[data-seat-anchor="${tour}"]`);
    const b = siege?.getBoundingClientRect();
    publierScene({ actif: b ? { x: b.left + b.width / 2, y: b.top + b.height / 2 } : null });
    // Les messages de la table se posent au-dessus de la main, jamais dessus.
    if (pied.current) {
      document.documentElement.style.setProperty('--pied-poche', `${pied.current.offsetHeight}px`);
    }
  }, [tour, mesures, tailleCase.width, tailleCase.height]);
  useEffect(
    () => () => {
      publierScene({ tapis: null, actif: null });
      document.documentElement.style.removeProperty('--pied-poche');
    },
    [],
  );

  // Un atout pointé ne survit pas au tour de parole.
  useEffect(() => setCouleur(null), [tour, game?.deal.round, dealKey]);
  useEffect(() => setVoirPli(false), [dealKey]);

  const surApproche = useCallback((etat: 'tenue' | 'prete' | null) => {
    if (!tapis.current) return;
    if (etat) tapis.current.dataset.pose = etat;
    else delete tapis.current.dataset.pose;
  }, []);

  if (!game) {
    return (
      <div className="felt grid h-full place-items-center p-6 text-center">
        <p>La partie est en cours. Vous n’êtes pas assis à cette table.</p>
      </div>
    );
  }

  const { deal } = game;
  const moi = game.seat;
  const regarde = game.spectating;
  const enJeu = deal.phase !== 'over' && game.status === 'playing' && !room.pausedBy;
  const monTour = !regarde && deal.turn === moi && enJeu;
  const aJouer = monTour && deal.phase === 'playing' && !syncing;
  const aParler = monTour && deal.phase === 'bidding' && !dealing;
  const encheresOuvertes = deal.phase === 'bidding' && !dealing;
  const envisagee: Suit | null = !aParler
    ? null
    : deal.round === 1 && deal.turnedCard
      ? suitOf(deal.turnedCard)
      : couleur;
  const isHost = room.players.find((player) => player.id === playerId)?.isHost ?? false;
  const finDeDonne =
    deal.phase === 'over' &&
    game.status === 'playing' &&
    !room.pausedBy &&
    !syncing &&
    !heldTrick &&
    wantsDealSummary(deal);

  /** Le paquet, posé devant le donneur : les cartes servies partent de là. */
  const dealFrom = (): Anchor | null => {
    const siege = document.querySelector(`[data-seat-anchor="${deal.dealer}"]`);
    const centre = document.querySelector('[data-table-center]');
    if (!siege || !centre) return null;
    const a = anchorOf(siege);
    const b = anchorOf(centre);
    return { cx: a.cx + (b.cx - a.cx) * 0.4, cy: a.cy + (b.cy - a.cy) * 0.4, width: 40, rotate: -6 };
  };
  const rang = (seat: Seat): number => (seat - nextSeat(deal.dealer) + 4) % 4;

  const jouer = (carte: CardId): Promise<unknown> => {
    if (apprend) {
      setApprend(false);
      try {
        localStorage.setItem(CLE_GESTE, '1');
      } catch {
        // Navigation privée : le conseil reviendra, ce n'est pas grave.
      }
    }
    return playCard(carte);
  };

  const parler = (action: 'take' | 'pass', suit?: Suit): void => {
    setCouleur(null);
    void bid(action, suit);
  };

  const refuser = (carte: CardId): void => {
    if (deal.phase !== 'playing') return;
    if (deal.turn !== moi) pushNotice('Ce n’est pas encore à vous de jouer.');
    else if (syncing) pushNotice('Un instant, le pli se ramasse.');
    else if (deal.trump) pushNotice(refusalReason(deal.trick, game.hand, deal.trump, moi, carte));
  };

  // La retourne tient dans la case, talon compris.
  const largeurRetourne = Math.min(
    mesures.carte * 1.3,
    ((tailleCase.height || 260) * 0.8) / RAPPORT,
    ((tailleCase.width || 300) * 0.8) / 1.5,
  );

  return (
    <div
      className={`felt table-poche relative h-full overflow-hidden ${aJouer || aParler ? 'felt--my-turn' : ''}`}
      data-couche={mesures.couche ? 'true' : undefined}
    >
      <Complement
        deal={deal}
        mySeat={moi}
        dealKey={dealKey}
        backWidth={22}
        dealFrom={dealFrom}
        dealOrder={rang}
      />
      <ArdoisePoche
        room={room}
        game={game}
        onAway={() => void setAway(true)}
        onLeave={() => void leaveRoom()}
      />

      <main ref={tapis} className="tapis-poche">
        {([0, 1, 2, 3] as Seat[]).map((seat) => {
          const player = room.players.find((candidate) => candidate.seat === seat);
          return (
            <SiegePoche
              key={seat}
              seat={seat}
              mySeat={moi}
              player={player}
              deal={deal}
              room={room}
              isTurn={deal.turn === seat && deal.phase !== 'over' && !syncing}
              dealKey={dealKey}
              dealFrom={dealFrom}
              onTakeSeat={regarde && player?.isBot === true ? () => void takeSeat(seat) : undefined}
            />
          );
        })}

        <div ref={caseRef} className="tapis-poche__case" style={{ zIndex: Z.trick }}>
          <TrickArea
            cards={heldTrick ? heldTrick.cards : deal.trick}
            mySeat={moi}
            trump={deal.trump}
            width={mesures.pli}
            dealKey={dealKey}
            winner={heldTrick && trickPhase !== 'land' ? heldTrick.winner : null}
            phase={heldTrick ? trickPhase : null}
            winnerPoints={heldTrick?.points ?? 0}
            containerWidth={tailleCase.width}
            containerHeight={tailleCase.height}
          />
          <AnimatePresence>
            {encheresOuvertes && (
              <EncheresPoche
                key={`${dealKey}:${deal.round}:${deal.round === 2 && aParler}`}
                deal={deal}
                monTour={aParler && !syncing}
                choix={couleur}
                largeur={largeurRetourne}
                onChoix={(suit) => (couleur === suit ? parler('take', suit) : setCouleur(suit))}
              />
            )}
          </AnimatePresence>
        </div>

        {/* Le dernier pli, en tas au bord du tapis : un appui le retourne. */}
        <button
          type="button"
          className="tas-poche"
          disabled={dernierPli === null}
          onClick={() => setVoirPli(true)}
          key={`tas-${recus}`}
          data-recu={recus > 0 ? 'true' : undefined}
        >
          <span className="tas-poche__cartes" aria-hidden="true">
            <LastTrickDrop trick={dernierPli} dealKey={dealKey} onLanded={() => setRecus((n) => n + 1)} />
          </span>
          <span className="tas-poche__mot">
            <span className="sr-only">Voir le </span>dernier pli
          </span>
        </button>
        {voirPli && (
          <button type="button" className="pli-montre" onClick={() => setVoirPli(false)}>
            <LastTrick
              trick={dernierPli}
              mySeat={moi}
              trump={deal.trump}
              players={room.players}
              width={Math.min(84, mesures.carte)}
              dealKey={dealKey}
              compact
              ticket
            />
            <span className="sr-only">Reposer le dernier pli</span>
          </button>
        )}
        <p className="tapis-poche__lacher" aria-hidden="true">
          Lâchez pour jouer
        </p>
      </main>

      <footer ref={pied} className="pied-poche" style={{ zIndex: Z.myHand }}>
        <ActionPoche
          room={room}
          game={game}
          actif={enJeu && !syncing}
          monTour={monTour}
          encheresOuvertes={encheresOuvertes}
          levee={levee}
          couleur={couleur}
          apprend={apprend}
          onJouer={() => {
            if (levee) void jouer(levee);
            setLevee(null);
          }}
          onParler={parler}
        />
        {!regarde && (
          <MainPoche
            cards={game.hand}
            playable={aJouer ? game.playable : []}
            trump={deal.trump}
            previewSuit={envisagee}
            mesures={mesures}
            dealKey={dealKey}
            dealOrder={rang(moi)}
            myTurn={aJouer}
            beloteAnnounced={deal.beloteSeat === moi && deal.beloteProgress > 0}
            levee={levee}
            onLevee={setLevee}
            onPlay={jouer}
            onRefuse={refuser}
            onApproche={surApproche}
            dealFrom={dealFrom}
          />
        )}
      </footer>

      <TableCries />

      <AnimatePresence>
        {room.pausedBy && (
          <PausedOverlay
            key="pause"
            room={room}
            isMe={room.pausedBy === playerId}
            onResume={() => void setAway(false)}
          />
        )}
        {finDeDonne && (
          <DealSummary key="note" game={game} room={room} onReady={() => void readyForNextDeal()} />
        )}
        {game.status === 'finished' && !syncing && !heldTrick && (
          <GameOver
            key="fin"
            game={game}
            room={room}
            isHost={isHost}
            onRestart={() => void rematch()}
            onLeave={() => void leaveRoom()}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
