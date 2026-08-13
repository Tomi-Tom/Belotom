import { useEffect, useMemo, useState } from 'react';

import { DECK, type SyncPayload } from '@belotom/engine';

import { Announcements, Notices, Spotlights } from './components/Overlays.js';
import { joinRoom } from './lib/actions.js';
import { preloadDeck } from './lib/cards.js';
import { loadName, loadToken } from './lib/identity.js';
import { socket } from './lib/socket.js';
import { createSyncQueue, useStore } from './lib/store.js';
import { Home } from './screens/Home.js';
import { Lobby } from './screens/Lobby.js';
import { Table } from './screens/Table.js';

/** Code de table lu dans l'URL (`#/t/ABCD`), pour les liens d'invitation. */
function readCode(): string {
  const match = /^#\/t\/([A-Za-z0-9]{4})$/.exec(location.hash);
  return match ? match[1]!.toUpperCase() : '';
}

export function App() {
  const room = useStore((state) => state.room);
  const deckTheme = useStore((state) => state.deckTheme);
  const setConnected = useStore((state) => state.setConnected);
  const pushNotice = useStore((state) => state.pushNotice);
  const connected = useStore((state) => state.connected);
  const [code, setCode] = useState(readCode);
  const [sessionEpoch, setSessionEpoch] = useState(0);
  const queue = useMemo(() => createSyncQueue(), []);

  useEffect(() => {
    const onHash = () => setCode(readCode());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    preloadDeck(deckTheme, DECK);
  }, [deckTheme]);

  useEffect(() => {
    const onSync = (payload: SyncPayload) => queue.push(payload);
    const onNotice = ({ message, tone }: { message: string; tone: 'info' | 'error' }) =>
      pushNotice(message, tone);
    // Chaque reconnexion ouvre un socket neuf, que le serveur ne rattache à
    // aucun joueur : il faut se réinscrire à la table, sinon on reste connecté
    // sans plus rien recevoir. `sessionEpoch` déclenche cette reprise.
    const onConnect = () => {
      setConnected(true);
      setSessionEpoch((epoch) => epoch + 1);
    };
    const onDisconnect = () => setConnected(false);

    socket.on('sync', onSync);
    socket.on('notice', onNotice);
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    setConnected(socket.connected);
    return () => {
      socket.off('sync', onSync);
      socket.off('notice', onNotice);
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
    };
  }, [queue, pushNotice, setConnected]);

  // Reprise automatique, au chargement comme après une coupure : on ne rejoint
  // tout seul que si l'on a déjà une place à cette table et un pseudo connu.
  useEffect(() => {
    if (!connected || !code) return;
    const name = loadName();
    if (!name || !loadToken(code)) return;
    void joinRoom(code, name);
  }, [connected, code, sessionEpoch]);

  const screen = !room ? (
    <Home initialCode={code} />
  ) : room.status === 'lobby' ? (
    <Lobby room={room} />
  ) : (
    <Table room={room} />
  );

  return (
    <div className="relative h-full">
      {screen}
      <Spotlights />
      <Announcements />
      <Notices />
      {!connected && (
        <div
          className="absolute inset-x-0 top-0 z-110 py-1.5 text-center text-xs font-semibold"
          style={{ background: 'var(--color-danger)', color: '#fff' }}
        >
          Connexion perdue — tentative de reconnexion…
        </div>
      )}
    </div>
  );
}
