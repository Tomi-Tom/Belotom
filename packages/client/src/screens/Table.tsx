import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';

import { nextSeat, suitOf, type RoomView, type Seat, type Suit } from '@belotom/engine';

import { BiddingPanel } from '../components/BiddingPanel.js';
import { Hand } from '../components/Hand.js';
import { Hud } from '../components/Hud.js';
import { LastTrick } from '../components/LastTrick.js';
import { DealSummary, GameOver, PausedOverlay } from '../components/Overlays.js';
import { Scoreboard } from '../components/Scoreboard.js';
import { SeatPanel } from '../components/SeatPanel.js';
import { TurnBanner } from '../components/TurnBanner.js';
import { TrickArea } from '../components/TrickArea.js';
import {
  bid,
  leaveRoom,
  playCard,
  readyForNextDeal,
  rematch,
  setAway,
  takeSeat,
} from '../lib/actions.js';
import { positionOf, seatAt, useMetrics } from '../lib/layout.js';
import { refusalReason } from '../lib/refusal.js';
import { useStore } from '../lib/store.js';

export function Table({ room }: { room: RoomView }) {
  const game = useStore((state) => state.game);
  const heldTrick = useStore((state) => state.heldTrick);
  const displayedLastTrick = useStore((state) => state.displayedLastTrick);
  const dealKey = useStore((state) => state.dealKey);
  const playerId = useStore((state) => state.playerId);
  const syncing = useStore((state) => state.syncing);
  const pushNotice = useStore((state) => state.pushNotice);
  const metrics = useMetrics();
  // Couleur pointee au second tour d'encheres. Le premier tour n'a pas de
  // choix a faire : c'est la carte retournee qui s'impose.
  const [hoveredSuit, setHoveredSuit] = useState<Suit | null>(null);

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
  const dealOver = deal.phase === 'over' && game.status === 'playing' && !room.pausedBy;

  const seatOf = (position: 'left' | 'top' | 'right'): Seat => seatAt(position, mySeat);
  // Le service commence au voisin du donneur et fait le tour dans l'ordre des
  // sièges : c'est ce rang qui cadence l'arrivée des cartes.
  const dealOrder = (seat: Seat): number => (seat - nextSeat(deal.dealer) + 4) % 4;

  const seatPanel = (seat: Seat) => (
    <SeatPanel
      seat={seat}
      mySeat={mySeat}
      position={positionOf(seat, mySeat)}
      player={room.players.find((player) => player.seat === seat)}
      cardCount={deal.handCounts[seat]}
      isTurn={deal.turn === seat && deal.phase !== 'over'}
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
      // Un spectateur choisit sa place parmi les robots, en connaissance de
      // cause : il a le tapis et les scores sous les yeux.
      onTakeSeat={
        watching && room.players.find((player) => player.seat === seat)?.isBot === true
          ? () => void takeSeat(seat)
          : undefined
      }
    />
  );

  const lastTrickPanel = (
    <LastTrick
      trick={displayedLastTrick}
      mySeat={mySeat}
      trump={deal.trump}
      players={room.players}
      width={metrics.mini}
      dealKey={dealKey}
      compact={metrics.compact}
    />
  );

  return (
    <div
      className={`felt relative flex h-full flex-col overflow-hidden ${
        myTurn || myBid ? 'felt--my-turn' : ''
      }`}
    >
      <Hud
        room={room}
        game={game}
        compact={metrics.compact}
        onLeave={() => void leaveRoom()}
        onAway={() => void setAway(true)}
      />

      {/* Sur mobile l'encart du dernier pli devient un bandeau sous la barre de
          score : il reste visible en permanence, sans empiéter sur le tapis. */}
      {metrics.compact && (
        <div className="flex shrink-0 flex-col gap-1 px-2 pb-1">
          <Scoreboard game={game} compact />
          {lastTrickPanel}
        </div>
      )}

      {/* La zone de jeu est plafonnée : sur un écran large, écarter les sièges
          jusqu'aux bords laisse un tapis à moitié mort et éloigne l'encart du
          pli de ce qu'il sert à comparer. */}
      <main
        className="relative mx-auto grid min-h-0 w-full max-w-[68rem] flex-1 items-center justify-items-center px-3"
        style={{
          gridTemplateRows: 'auto minmax(0, 1fr)',
          gridTemplateColumns: `${metrics.compact ? '5rem' : '15rem'} minmax(0, 1fr) ${
            metrics.compact ? '5rem' : '15rem'
          }`,
        }}
      >
        <div style={{ gridArea: '1 / 2 / 2 / 3' }}>{seatPanel(seatOf('top'))}</div>

        {/* L'encart du dernier pli vit dans la colonne de gauche, au-dessus du
            siège : assez près du tapis pour comparer d'un coup d'oeil, sans
            jamais recouvrir personne. */}
        <div
          style={{ gridArea: '1 / 1 / 3 / 2' }}
          className="flex h-full w-full flex-col justify-center gap-5"
        >
          {!metrics.compact && lastTrickPanel}
          {seatPanel(seatOf('left'))}
        </div>

        {/* Marque à droite, dernier pli à gauche : les deux surfaces qu'on
            consulte sans quitter la table des yeux. */}
        <div
          style={{ gridArea: '1 / 3 / 3 / 4' }}
          className="flex h-full w-full flex-col justify-center gap-5"
        >
          {!metrics.compact && <Scoreboard game={game} compact={false} />}
          {seatPanel(seatOf('right'))}
        </div>

        <div style={{ gridArea: '2 / 2 / 3 / 3' }} className="relative grid place-items-center">
          <TrickArea
            cards={trickCards}
            mySeat={mySeat}
            trump={deal.trump}
            width={metrics.trick}
            dealKey={dealKey}
            winner={heldTrick ? heldTrick.winner : null}
            winnerPoints={heldTrick?.points ?? 0}
          />

          {/* Le panneau d'enchères tient dans la case centrale : assez grand
              pour porter la décision, mais il ne recouvre ni le joueur d'en
              face ni la main, qu'il faut consulter en même temps. */}
          <AnimatePresence>
            {deal.phase === 'bidding' && (
              <motion.div key="bidding" className="absolute inset-0 z-90 grid place-items-center">
                <BiddingPanel
                  game={game}
                  players={room.players}
                  cardWidth={metrics.trick * 0.9}
                  compact={metrics.compact}
                  onBid={(action, suit) => void bid(action, suit)}
                  onPreviewSuit={setHoveredSuit}
                  busy={deal.turn !== mySeat || syncing}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>

      <footer className="relative z-60 flex shrink-0 flex-col items-center pb-4">
        <TurnBanner
          turn={deal.turn}
          mySeat={mySeat}
          players={room.players}
          active={deal.phase !== 'over' && !room.pausedBy && game.status === 'playing'}
          bidding={deal.phase === 'bidding'}
          deadline={room.turnDeadline}
          turnDurationMs={room.turnDurationMs}
        />
        {seatPanel(mySeat)}
        {watching ? (
          <p className="spectator-note">
            <span aria-hidden="true">👁</span>{' '}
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
          dealKey={dealKey}
          dealOrder={dealOrder(mySeat)}
          myTurn={myTurn}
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
        {game.status === 'finished' && (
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
