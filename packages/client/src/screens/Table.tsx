import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';

import { suitOf, type RoomView, type Seat, type Suit } from '@belotom/engine';

import { BiddingPanel } from '../components/BiddingPanel.js';
import { Hand } from '../components/Hand.js';
import { Hud } from '../components/Hud.js';
import { LastTrick } from '../components/LastTrick.js';
import { DealSummary, GameOver, PausedOverlay } from '../components/Overlays.js';
import { SeatPanel } from '../components/SeatPanel.js';
import { TurnBanner } from '../components/TurnBanner.js';
import { TrickArea } from '../components/TrickArea.js';
import { bid, leaveRoom, playCard, readyForNextDeal, rematch, setAway } from '../lib/actions.js';
import { positionOf, useMetrics } from '../lib/layout.js';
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
  const myTurn = deal.turn === mySeat && deal.phase === 'playing' && !syncing;
  const myBid = deal.phase === 'bidding' && deal.turn === mySeat;
  // Pendant qu'il decide de prendre, le joueur voit dans sa main ce que la
  // couleur en jeu lui donnerait comme atout.
  const previewSuit: Suit | null = !myBid
    ? null
    : deal.round === 1 && deal.turnedCard
      ? suitOf(deal.turnedCard)
      : hoveredSuit;
  const dealOver = deal.phase === 'over' && game.status === 'playing' && !room.pausedBy;

  const seatOf = (position: 'left' | 'top' | 'right'): Seat => {
    const delta = { right: 1, top: 2, left: 3 }[position];
    return ((mySeat + delta) % 4) as Seat;
  };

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
      beloteHere={deal.beloteSeat === seat}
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
      {metrics.compact && <div className="shrink-0 px-2 pb-1">{lastTrickPanel}</div>}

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

        <div style={{ gridArea: '1 / 3 / 3 / 4' }} className="w-full self-center">
          {seatPanel(seatOf('right'))}
        </div>

        <div style={{ gridArea: '2 / 2 / 3 / 3' }} className="grid place-items-center">
          <TrickArea
            cards={trickCards}
            mySeat={mySeat}
            trump={deal.trump}
            width={metrics.trick}
            dealKey={dealKey}
            winner={heldTrick ? heldTrick.winner : null}
            turnedCard={deal.phase === 'bidding' ? deal.turnedCard : null}
          />
        </div>

        <AnimatePresence>
          {deal.phase === 'bidding' && (
            <motion.div key="bidding" className="absolute bottom-2 z-90">
              <BiddingPanel
                game={game}
                players={room.players}
                onBid={(action, suit) => void bid(action, suit)}
                onPreviewSuit={setHoveredSuit}
                busy={deal.turn !== mySeat || syncing}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <footer className="relative z-60 flex shrink-0 flex-col items-center pb-3">
        <TurnBanner
          turn={deal.turn}
          mySeat={mySeat}
          players={room.players}
          active={deal.phase !== 'over' && !room.pausedBy && game.status === 'playing'}
          bidding={deal.phase === 'bidding'}
        />
        {seatPanel(mySeat)}
        <Hand
          idle={!myTurn}
          cards={game.hand}
          playable={myTurn ? game.playable : []}
          trump={deal.trump}
          previewSuit={previewSuit}
          width={metrics.hand}
          dealKey={dealKey}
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
