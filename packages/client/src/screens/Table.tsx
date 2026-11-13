import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';

import { nextSeat, suitOf, type Card as CardId, type DealView, type RoomView, type Seat, type Suit } from '@belotom/engine';

import { anchorBySelector, anchorOf, takeOrigin, useFlights, type Anchor } from '../anim/flight.js';
import { DEAL, SPRING, Z } from '../anim/tokens.js';
import { useAmbianceDeSalle } from '../audio/ambiance.js';
import { BiddingPanel } from '../components/BiddingPanel.js';
import { Hand } from '../components/Hand.js';
import { Hud } from '../components/Hud.js';
import { LastTrick, LastTrickDrop } from '../components/LastTrick.js';
import { DealSummary, GameOver, PausedOverlay, wantsDealSummary } from '../components/Overlays.js';
import { Scoreboard } from '../components/Scoreboard.js';
import { SeatPanel } from '../components/SeatPanel.js';
import { TurnBanner } from '../components/TurnBanner.js';
import { OrdreAtout } from '../components/HelpPanel.js';
import { IconOeil, IconTelephone } from '../components/Icons.js';
import { TableCries } from '../components/TableCries.js';
import { TrickArea } from '../components/TrickArea.js';
import { TasDePlis } from '../components/TasDePlis.js';
import {
  bid,
  leaveRoom,
  playCard,
  readyForNextDeal,
  rematch,
  setAway,
  takeSeat,
} from '../lib/actions.js';
import { publierScene } from '../decor/scene.js';
import { positionOf, seatAt, trickGeometry, useElementSize, useMetrics } from '../lib/layout.js';
import { refusalReason } from '../lib/refusal.js';
import { useStore } from '../lib/store.js';

export function Table({ room }: { room: RoomView }) {
  // La salle murmure tant qu'on est à table (réglable dans l'aide).
  useAmbianceDeSalle();
  const game = useStore((state) => state.game);
  const heldTrick = useStore((state) => state.heldTrick);
  const trickPhase = useStore((state) => state.trickPhase);
  const displayedLastTrick = useStore((state) => state.displayedLastTrick);
  const dealKey = useStore((state) => state.dealKey);
  const playerId = useStore((state) => state.playerId);
  const syncing = useStore((state) => state.syncing);
  const pushNotice = useStore((state) => state.pushNotice);
  const metrics = useMetrics();
  const [trickCellRef, trickCellSize] = useElementSize<HTMLDivElement>();
  // Couleur pointee au second tour d'encheres. Le premier tour n'a pas de
  // choix a faire : c'est la carte retournee qui s'impose.
  const [hoveredSuit, setHoveredSuit] = useState<Suit | null>(null);

  /**
   * L'encart du dernier pli, replié ou non, sur les petits écrans.
   *
   * C'est une surface de consultation : on y revient quand on doute de qui a
   * fourni quoi, pas à chaque carte. En portrait elle tient sans gêner et reste
   * ouverte ; en paysage de téléphone les 390 px de haut sont entièrement
   * comptés, et quatre-vingts d'entre eux consacrés à un pli déjà joué se
   * prennent sur le tapis et sur la main. Elle se replie donc, et un appui la
   * rouvre.
   */
  const [asideOpen, setAsideOpen] = useState(!metrics.short);
  const [received, setReceived] = useState(0);

  useEffect(() => {
    setAsideOpen(!metrics.short);
  }, [metrics.short]);

  /*
   * Le décor apprend où poser le tapis (autour de la case du pli) et vers
   * quel siège faire glisser la lumière (celui qui a la main).
   */
  const turnSeat = game && game.deal.phase !== 'over' ? game.deal.turn : null;
  useEffect(() => {
    const cell = trickCellRef.current;
    if (cell) {
      const b = cell.getBoundingClientRect();
      publierScene({ pli: { x: b.left, y: b.top, w: b.width, h: b.height } });
    }
    const siege =
      turnSeat === null ? null : document.querySelector(`[data-seat-anchor="${turnSeat}"]`);
    if (siege) {
      const b = siege.getBoundingClientRect();
      publierScene({ actif: { x: b.left + b.width / 2, y: b.top + b.height / 2 } });
    } else {
      publierScene({ actif: null });
    }
  }, [trickCellRef, trickCellSize.width, trickCellSize.height, turnSeat, metrics]);
  useEffect(() => () => publierScene({ pli: null, actif: null }), []);

  if (!game) {
    return (
      <div className="felt grid h-full place-items-center p-6 text-center">
        <p style={{ color: 'var(--text-mid)' }}>
          La partie est en cours. Vous n’êtes pas assis à cette table.
        </p>
      </div>
    );
  }

  const { deal } = game;
  const mySeat = game.seat;
  const isHost = room.players.find((player) => player.id === playerId)?.isHost ?? false;
  const trickCards = heldTrick ? heldTrick.cards : deal.trick;
  // Un spectateur n'a ni tour ni enchère : son siège est celui du donneur, dont
  // il emprunte le point de vue, et sans cette garde il croirait devoir jouer
  // les cartes de quelqu'un d'autre.
  const watching = game.spectating;
  const myTurn = !watching && deal.turn === mySeat && deal.phase === 'playing' && !syncing;
  const myBid = !watching && deal.phase === 'bidding' && deal.turn === mySeat;
  // Pendant qu'il decide de prendre, le joueur voit dans sa main ce que la
  // couleur en jeu lui donnerait comme atout.
  const previewSuit: Suit | null = !myBid
    ? null
    : deal.round === 1 && deal.turnedCard
      ? suitOf(deal.turnedCard)
      : hoveredSuit;
  const dealing = useStore((state) => state.dealing);
  // Le résumé attend que le dernier pli soit ramassé : le dix de der se voit
  // partir avant que la fenêtre ne s'ouvre.
  const dealOver =
    deal.phase === 'over' &&
    game.status === 'playing' &&
    !room.pausedBy &&
    !syncing &&
    !heldTrick &&
    wantsDealSummary(deal);
  // Les enchères attendent que la donne soit servie : on ne demande pas
  // « Prendre à trèfle ? » avant que les cartes ne soient arrivées.
  const biddingOpen = deal.phase === 'bidding' && !dealing;

  const seatOf = (position: 'left' | 'top' | 'right'): Seat => seatAt(position, mySeat);
  // Le service commence au voisin du donneur et fait le tour dans l'ordre des
  // sièges : c'est ce rang qui cadence l'arrivée des cartes.
  const dealOrder = (seat: Seat): number => (seat - nextSeat(deal.dealer) + 4) % 4;

  /**
   * Le paquet : posé sur le tapis devant le donneur, un peu vers le centre.
   * C'est de là que partent toutes les cartes servies — on voit qui donne, et
   * dans quel ordre la table est servie.
   */
  const dealFrom = (): Anchor | null => {
    const seat = document.querySelector(`[data-seat-anchor="${deal.dealer}"]`);
    const center = document.querySelector('[data-table-center]');
    if (!seat || !center) return null;
    const from = anchorOf(seat);
    const to = anchorOf(center);
    const t = 0.42;
    return {
      cx: from.cx + (to.cx - from.cx) * t,
      cy: from.cy + (to.cy - from.cy) * t,
      width: metrics.back,
      rotate: -6,
    };
  };

  const seatPanel = (seat: Seat) => (
    <SeatPanel
      // En haut toujours, et partout dans une fenêtre basse : une rangée de
      // dos posée à côté du joueur plutôt que sous lui.
      row={positionOf(seat, mySeat) === 'top' || metrics.short}
      tight={metrics.short}
      seat={seat}
      mySeat={mySeat}
      position={positionOf(seat, mySeat)}
      player={room.players.find((player) => player.seat === seat)}
      cardCount={deal.handCounts[seat]}
      // Le tour suivant ne s'allume qu'une fois l'étape en cours jouée : pas
      // pendant qu'on lit le pli qui vient de se terminer.
      isTurn={deal.turn === seat && deal.phase !== 'over' && !syncing}
      isTaker={deal.taker === seat}
      trump={deal.trump}
      backWidth={metrics.back}
      deadline={room.turnDeadline}
      turnDurationMs={room.turnDurationMs}
      dealOrder={dealOrder(seat)}
      dealKey={dealKey}
      isDealer={deal.dealer === seat}
      firstSpeaker={deal.phase === 'bidding' && seat === nextSeat(deal.dealer)}
      beloteHere={deal.beloteSeat === seat}
      dealFrom={dealFrom}
      // Un spectateur choisit sa place parmi les robots, en connaissance de
      // cause : il a le tapis et les scores sous les yeux.
      onTakeSeat={
        watching && room.players.find((player) => player.seat === seat)?.isBot === true
          ? () => void takeSeat(seat)
          : undefined
      }
    />
  );

  const biddingPanel = (
    <BiddingPanel
      game={game}
      players={room.players}
      cardWidth={metrics.trick * 0.9}
      // Sur une tablette, la case du pli est plus étroite que le panneau
      // étalé : il débordait sur les sièges voisins. Il s'empile alors.
      compact={metrics.compact || (trickCellSize.width > 0 && trickCellSize.width < 560)}
      coarse={metrics.coarse}
      onBid={(action, suit) => void bid(action, suit)}
      onPreviewSuit={setHoveredSuit}
      busy={deal.turn !== mySeat || syncing}
    />
  );

  /*
   * L'antisèche des trois premières donnes : l'ordre des cartes, à l'atout et
   * à la couleur. Elle était posée en bas du tapis, à 30 % d'opacité — un
   * contraste de 1,2:1, et en travers du bandeau du tour et de l'avatar. Elle
   * rejoint la marque, au calque du HUD, lisible en entier.
   */
  // Sur téléphone, elle reste derrière le bouton d'aide : chaque ligne prise
  // en haut l'est sur le tapis.
  /*
   * Sur un écran d'ordinateur assez haut, les objets qu'on consulte sont
   * posés dans les coins, comme sur la table du Bistrot : l'ardoise du score
   * en haut à gauche, le sous-bock de l'atout en haut à droite, le ticket du
   * dernier pli en bas à gauche. Les sièges et le pli gardent leurs places.
   */
  const coins = !metrics.compact && !metrics.short;
  const antiseche = game.dealNumber <= 3 && coins && <OrdreAtout className="tnum" />;
  const cheatSheet = game.dealNumber <= 3 && !metrics.compact && !metrics.short && !coins && (
    <div
      className="glass mt-3 rounded-2xl px-3 py-2"
      style={{ color: 'var(--text-mid)' }}
    >
      <OrdreAtout className="tnum text-center" />
    </div>
  );

  /*
   * Les tas de plis, de part et d'autre du pli, quand la case laisse la
   * place de les poser sans mordre sur les cartes du pli.
   */
  const tasLargeur = Math.round(metrics.trick * 0.62);
  const pliBoite = trickGeometry(metrics.trick, trickCellSize.width, trickCellSize.height).box;
  const margeCote = (trickCellSize.width - pliBoite) / 2;
  const tas =
    coins && deal.phase !== 'bidding' && margeCote >= tasLargeur + 40 ? (
      <TasDePlis
        tricks={deal.tricks}
        shown={displayedLastTrick ? displayedLastTrick.index + 1 : 0}
        mySeat={mySeat}
        width={tasLargeur}
        inset={{
          x: Math.max(12, (margeCote - tasLargeur) / 2 - 6),
          bottom: Math.max(12, (trickCellSize.height - pliBoite) / 2 + 8),
        }}
      />
    ) : null;

  const lastTrickPanel = (
    <LastTrick
      trick={displayedLastTrick}
      mySeat={mySeat}
      trump={deal.trump}
      players={room.players}
      width={metrics.mini}
      dealKey={dealKey}
      compact={metrics.compact || metrics.short}
      ticket={coins}
    />
  );

  return (
    <div
      className={`felt relative flex h-full flex-col overflow-hidden ${
        myTurn || myBid ? 'felt--my-turn' : ''
      }`}
    >
      <Complement
        deal={deal}
        mySeat={mySeat}
        dealKey={dealKey}
        backWidth={metrics.back}
        dealFrom={dealFrom}
        dealOrder={dealOrder}
      />
      <Hud
        room={room}
        game={game}
        compact={metrics.compact}
        ultraCompact={metrics.ultraCompact}
        onLeave={() => void leaveRoom()}
        onAway={() => void setAway(true)}
        coins={coins}
        ardoise={coins ? <Scoreboard game={game} compact={false} ardoise /> : undefined}
        antiseche={antiseche || undefined}
      />
      {coins && (
        <div className="ticket-coin" style={{ zIndex: Z.hud }}>
          {lastTrickPanel}
        </div>
      )}

      {/* Sur mobile l'encart du dernier pli devient un bandeau sous la barre de
          score. La marque reste toujours là — c'est avec elle qu'on décide de
          prendre ; le pli précédent se replie derrière un appui. */}
      {metrics.compact && (
        <div className="safe-x flex shrink-0 flex-col gap-1 pb-1">
          <div className="flex items-stretch gap-1.5">
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <Scoreboard game={game} compact />
            </div>
            <motion.button
              type="button"
              onClick={() => setAsideOpen((open) => !open)}
              aria-expanded={asideOpen}
              className="glass relative grid w-12 shrink-0 place-items-center gap-0.5 rounded-2xl text-center leading-none font-bold"
              style={{ color: asideOpen ? 'var(--gold)' : 'var(--text-mid)' }}
              // Replié, le bouton reçoit le pli ramassé et l'accuse d'un rebond.
              key={`pli-${received}`}
              initial={received > 0 ? { scale: 1.18 } : false}
              animate={{ scale: 1 }}
              transition={SPRING.badge}
            >
              {!asideOpen && (
                <LastTrickDrop
                  trick={displayedLastTrick}
                  dealKey={dealKey}
                  onLanded={() => setReceived((n) => n + 1)}
                />
              )}
              <span className="flex flex-col items-center gap-1">
                <span className="text-[9px] tracking-[0.06em]">PLI</span>
                <span className="text-[13px]" aria-hidden="true">
                  {asideOpen ? '▴' : '▾'}
                </span>
              </span>
              <span className="sr-only">
                {asideOpen ? 'Replier le dernier pli' : 'Voir le dernier pli'}
              </span>
            </motion.button>
          </div>
          {asideOpen && lastTrickPanel}
        </div>
      )}

      {/* La zone de jeu est plafonnée : sur un écran large, écarter les sièges
          jusqu'aux bords laisse un tapis à moitié mort et éloigne l'encart du
          pli de ce qu'il sert à comparer. */}
      <main
        className={`relative mx-auto grid min-h-0 w-full flex-1 items-center justify-items-center px-3 ${
          // Les coins portent l'ardoise et le sous-bock : sur un grand écran,
          // les sièges s'écartent vers eux, comme autour d'une vraie table.
          coins ? 'max-w-[84rem] pt-5' : 'max-w-[68rem]'
        }`}
        style={{
          gridTemplateRows: 'auto minmax(0, 1fr)',
          gridTemplateColumns: `${metrics.compact ? '5rem' : '15rem'} minmax(0, 1fr) ${
            metrics.compact ? '5rem' : '15rem'
          }`,
        }}
      >
        <div className="relative" style={{ gridArea: '1 / 2 / 2 / 3', zIndex: Z.opponentHands }}>
          {seatPanel(seatOf('top'))}
        </div>

        {/* L'encart du dernier pli vit dans la colonne de gauche, au-dessus du
            siège : assez près du tapis pour comparer d'un coup d'oeil, sans
            jamais recouvrir personne. */}
        <div
          style={{ gridArea: '1 / 1 / 3 / 2',
            // Sous l'ardoise et le sous-bock, jamais dessous.
            ...(coins ? { paddingTop: 'calc(150px * var(--k, 1))' } : {}) }}
          className={`flex h-full w-full flex-col gap-5 ${metrics.short ? 'justify-between py-1' : 'justify-center'}`}
        >
          {!metrics.compact && !coins && (
            <div className="relative" style={{ zIndex: Z.hud }}>
              {lastTrickPanel}
            </div>
          )}
          <div className="relative" style={{ zIndex: Z.opponentHands }}>
            {seatPanel(seatOf('left'))}
          </div>
        </div>

        {/* Marque à droite, dernier pli à gauche : les deux surfaces qu'on
            consulte sans quitter la table des yeux. */}
        <div
          style={{ gridArea: '1 / 3 / 3 / 4',
            // Sous l'ardoise et le sous-bock, jamais dessous.
            ...(coins ? { paddingTop: 'calc(150px * var(--k, 1))' } : {}) }}
          className={`flex h-full w-full flex-col gap-5 ${metrics.short ? 'justify-between py-1' : 'justify-center'}`}
        >
          {!metrics.compact && !coins && (
            <div className="relative" style={{ zIndex: Z.hud }}>
              <Scoreboard game={game} compact={metrics.short} />
              {cheatSheet}
            </div>
          )}
          <div className="relative" style={{ zIndex: Z.opponentHands }}>
            {seatPanel(seatOf('right'))}
          </div>
        </div>

        <div
          ref={trickCellRef}
          style={{ gridArea: '2 / 2 / 3 / 3', zIndex: Z.trick }}
          // La case s'étire sur toute sa cellule de grille : c'est cette
          // taille-là, et non celle de son contenu, que mesure le pli pour se
          // borner. Centrée sur son contenu, elle se mesurait elle-même et le
          // bornage ne réduisait jamais rien.
          className="relative grid min-h-0 min-w-0 place-items-center self-stretch justify-self-stretch"
        >
          {/* L'antisèche descend dans le jeu les trois premières donnes : c'est
              là qu'on hésite, et ouvrir un panneau pour vérifier que le valet
              passe devant le neuf coupe la partie. Ensuite elle s'efface —
              l'aide complète reste derrière son bouton. */}
          {tas}
          <TrickArea
            cards={trickCards}
            mySeat={mySeat}
            trump={deal.trump}
            width={metrics.trick}
            dealKey={dealKey}
            // La quatrième carte se pose d'abord comme les autres : le
            // gagnant n'est désigné qu'une fois le pli complet à l'arrêt.
            winner={heldTrick && trickPhase !== 'land' ? heldTrick.winner : null}
            phase={heldTrick ? trickPhase : null}
            winnerPoints={heldTrick?.points ?? 0}
            containerWidth={trickCellSize.width}
            containerHeight={trickCellSize.height}
          />

          {/* Le panneau d'enchères tient dans la case centrale : assez grand
              pour porter la décision, mais il ne recouvre ni le joueur d'en
              face ni la main, qu'il faut consulter en même temps. */}
          {!metrics.compact && (
            <AnimatePresence>
              {biddingOpen && (
                <motion.div
                  key="bidding"
                  className="absolute inset-0 grid place-items-center"
                  style={{ zIndex: Z.hud }}
                >
                  {biddingPanel}
                </motion.div>
              )}
            </AnimatePresence>
          )}
        </div>

        {/*
          Sur téléphone, le panneau prend tout le tapis.

          La case centrale n'y fait que deux cents pixels de haut et deux cents
          de large : les trois tuiles de couleur du second tour s'y empilaient
          en colonne, et le bouton « Passer » tombait hors du cadre — sans rien
          pour signaler qu'il existait, ce qui revenait à forcer la prise. Le
          panneau se cale donc sur tout l'espace de jeu, sièges compris : à
          l'instant des enchères, on ne regarde ni le dos des voisins ni le
          tapis vide. La main, elle, reste dessous et visible : c'est elle qu'on
          consulte pour décider.
        */}
        {metrics.compact && (
          <AnimatePresence>
            {biddingOpen && (
              <motion.div
                key="bidding-compact"
                className="absolute inset-0 grid place-items-center px-1"
                style={{ zIndex: Z.hud }}
              >
                {biddingPanel}
              </motion.div>
            )}
          </AnimatePresence>
        )}
      </main>

      <footer
        className="safe-bottom safe-x relative flex shrink-0 flex-col items-center"
        style={{ zIndex: Z.myHand }}
      >
        <TurnBanner
          turn={deal.turn}
          mySeat={mySeat}
          players={room.players}
          active={deal.phase !== 'over' && !room.pausedBy && game.status === 'playing' && !syncing}
          bidding={deal.phase === 'bidding'}
          deadline={room.turnDeadline}
          turnDurationMs={room.turnDurationMs}
          slim={metrics.short}
        />
        {/* Sur ordinateur, mon siège se range à côté de la main plutôt qu'au-
            dessus : soixante-dix pixels de hauteur rendus au tapis. */}
        {metrics.compact ? (
          seatPanel(mySeat)
        ) : (
          <div
            className="absolute bottom-[max(1rem,env(safe-area-inset-bottom))]"
            style={{ left: `calc(50% + ${(7 * metrics.step + metrics.hand) / 2 + 48}px)` }}
          >
            {seatPanel(mySeat)}
          </div>
        )}
        {watching ? (
          <p className="spectator-note">
            <IconOeil className="inline size-4 align-text-bottom" />{' '}
            {room.players.some((player) => player.isBot)
              ? 'Vous regardez la partie. Pour jouer, prenez la place d’un robot : le bouton est sur son siège.'
              : 'Vous regardez la partie. Les mains restent cachées — un spectateur qui voit les cartes n’est plus un spectateur.'}
          </p>
        ) : (
        <Hand
          idle={!myTurn}
          cards={game.hand}
          playable={myTurn ? game.playable : []}
          trump={deal.trump}
          previewSuit={previewSuit}
          width={metrics.hand}
          step={metrics.step}
          fanSpread={metrics.fanSpread}
          coarse={metrics.coarse}
          dealKey={dealKey}
          dealOrder={dealOrder(mySeat)}
          peek={metrics.short}
          myTurn={myTurn}
          /* `beloteProgress` passe à 1 puis 2 quand le porteur annonce : c'est
             le même point d'accroche que le spotlight « Belote ! ». La main ne
             se penche que si c'est la sienne. */
          beloteAnnounced={deal.beloteSeat === mySeat && deal.beloteProgress > 0}
          dealFrom={dealFrom}
          onPlay={(card) => void playCard(card)}
          onRefuse={(card) => {
            if (deal.phase !== 'playing') return;
            if (deal.turn !== mySeat) {
              pushNotice('Ce n’est pas encore à vous de jouer.');
              return;
            }
            if (deal.trump) {
              pushNotice(refusalReason(deal.trick, game.hand, deal.trump, mySeat, card));
            }
          }}
        />
        )}
      </footer>

      {/* Visible seulement sur un téléphone couché : c'est la feuille de style
          qui décide, pour que la table ne se remonte pas à chaque rotation. */}
      <div className="rotate-note" role="status">
        <div className="flex flex-col items-center gap-3">
          <IconTelephone className="rotate-note-glyph size-10" />
          <p className="text-base font-bold">Belotom se joue à la verticale.</p>
          <p className="max-w-[22rem] text-sm" style={{ color: 'var(--text-mid)' }}>
            Quatre sièges, un tapis et huit cartes en main : couché, votre éventail passe
            sous le bord de l’écran. Redressez le téléphone, la partie continue.
          </p>
        </div>
      </div>

      {/* Coupe, dix de der, capot : des autocollants posés sur le tapis,
          au-dessus du pli, sous les fenêtres ; belote et rebelote, une
          annonce en plein écran. Rien n'y capte de clic. */}
      <TableCries />

      <AnimatePresence>
        {room.pausedBy && (
          <PausedOverlay
            key="paused"
            room={room}
            isMe={room.pausedBy === playerId}
            onResume={() => void setAway(false)}
          />
        )}
        {dealOver && (
          <DealSummary
            key="summary"
            game={game}
            room={room}
            onReady={() => void readyForNextDeal()}
          />
        )}
        {/* Comme le résumé de donne : le verdict attend que le dernier pli
            soit ramassé. Il restait figé au centre, sous le score final. */}
        {game.status === 'finished' && !syncing && !heldTrick && (
          <GameOver
            key="over"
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

/*
 * Le complément, après la prise. Les mains adverses ne montrent que cinq dos :
 * leurs trois cartes de plus partent du paquet et s'y fondent. La retourne,
 * elle, quitte le panneau d'enchères pour le jeu du preneur — de face, et se
 * retourne en arrivant chez un adversaire. (Chez soi, c'est la main qui la
 * fait venir : voir `Hand`.)
 */
function Complement({
  deal,
  mySeat,
  dealKey,
  backWidth,
  dealFrom,
  dealOrder,
}: {
  deal: DealView;
  mySeat: Seat;
  dealKey: number;
  backWidth: number;
  dealFrom: () => Anchor | null;
  dealOrder: (seat: Seat) => number;
}) {
  const turnUp = useRef<{ key: number; card: CardId } | null>(null);
  if (deal.turnedCard) turnUp.current = { key: dealKey, card: deal.turnedCard };
  const completed = useRef<number | null>(null);
  useEffect(() => {
    if (deal.phase !== 'playing' || deal.taker === null || completed.current === dealKey) return;
    completed.current = dealKey;
    // Une reprise en cours de donne n'a rien à servir.
    if (deal.trick.length > 0 || deal.lastTrick !== null) return;
    const deck = dealFrom();
    if (!deck) return;
    const { launch } = useFlights.getState();
    for (const seat of [0, 1, 2, 3] as Seat[]) {
      if (seat === mySeat) continue;
      const target = anchorBySelector(`[data-seat-hand="${seat}"]`, backWidth);
      if (!target) continue;
      const count = seat === deal.taker ? 2 : 3;
      for (let i = 0; i < count; i++) {
        launch({
          face: null,
          from: deck,
          to: target,
          delay: DEAL.packet + dealOrder(seat) * DEAL.seat * 0.5 + i * DEAL.card * 2,
          transition: SPRING.deal,
        });
      }
      // La vue dit où la retourne est partie (`turnUp.holder`) ; un serveur
      // plus ancien ne le dit pas, et c'est alors le preneur.
      const up = turnUp.current;
      const holder = deal.turnUp ? deal.turnUp.holder : deal.taker;
      const card = deal.turnUp?.card ?? up?.card;
      if (seat === holder && card && up && up.key === dealKey) {
        const from = takeOrigin(`${dealKey}:${card}`);
        if (from) launch({ face: card, hide: true, from, to: target, transition: SPRING.flight });
      }
    }
    // Une fois par donne, au passage en jeu : le reste est lu à cet instant.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deal.phase, deal.taker, dealKey]);
  return null;
}
