import { AnimatePresence, motion } from 'motion/react';

import { type RoomView, type Seat } from '@belotom/engine';

import { BiddingPanel } from '../components/BiddingPanel.js';
import { Hand } from '../components/Hand.js';
import { Hud } from '../components/Hud.js';
import { LastTrick } from '../components/LastTrick.js';
import { DealSummary, GameOver } from '../components/Overlays.js';
import { SeatPanel } from '../components/SeatPanel.js';
import { TrickArea } from '../components/TrickArea.js';
import { bid, leaveRoom, playCard, readyForNextDeal, startGame } from '../lib/actions.js';
import { positionOf, useMetrics } from '../lib/layout.js';
import { useStore } from '../lib/store.js';

export function Table({ room }: { room: RoomView }) {
  const game = useStore((state) => state.game);
  const heldTrick = useStore((state) => state.heldTrick);
  const displayedLastTrick = useStore((state) => state.displayedLastTrick);
  const dealKey = useStore((state) => state.dealKey);
  const playerId = useStore((state) => state.playerId);
  const syncing = useStore((state) => state.syncing);
  const metrics = useMetrics();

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
  const dealOver = deal.phase === 'over' && game.status === 'playing';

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
    <div className="felt relative flex h-full flex-col overflow-hidden">
      <Hud room={room} game={game} compact={metrics.compact} onLeave={() => void leaveRoom()} />

      {/* Sur mobile l'encart du dernier pli devient un bandeau sous la barre de
          score : il reste visible en permanence, sans empiéter sur le tapis. */}
      {metrics.compact && <div className="shrink-0 px-2 pb-1">{lastTrickPanel}</div>}

      <main
        className="relative grid min-h-0 flex-1 items-center justify-items-center px-3"
        style={{
          gridTemplateRows: 'auto minmax(0, 1fr)',
          gridTemplateColumns: `${metrics.compact ? '4.5rem' : '11rem'} minmax(0, 1fr) ${
            metrics.compact ? '4.5rem' : '11rem'
          }`,
        }}
      >
        <div style={{ gridArea: '1 / 2 / 2 / 3' }}>{seatPanel(seatOf('top'))}</div>
        <div style={{ gridArea: '2 / 1 / 3 / 2' }}>{seatPanel(seatOf('left'))}</div>
        <div style={{ gridArea: '2 / 3 / 3 / 4' }}>{seatPanel(seatOf('right'))}</div>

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

        {!metrics.compact && (
          <div className="absolute top-0 left-3 z-50 w-[13rem]">{lastTrickPanel}</div>
        )}

        <AnimatePresence>
          {deal.phase === 'bidding' && (
            <motion.div key="bidding" className="absolute bottom-2 z-90">
              <BiddingPanel
                game={game}
                players={room.players}
                onBid={(action, suit) => void bid(action, suit)}
                busy={deal.turn !== mySeat || syncing}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <footer className="relative z-60 flex shrink-0 flex-col items-center pb-3">
        {seatPanel(mySeat)}
        <Hand
          cards={game.hand}
          playable={myTurn ? game.playable : []}
          trump={deal.trump}
          width={metrics.hand}
          dealKey={dealKey}
          myTurn={myTurn}
          onPlay={(card) => void playCard(card)}
        />
      </footer>

      <AnimatePresence>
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
            onRestart={() => void startGame()}
            onLeave={() => void leaveRoom()}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
