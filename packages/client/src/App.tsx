import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';

import { DECK, type SyncPayload } from '@belotom/engine';

import { Z } from './anim/tokens.js';
import { FlightLayer } from './components/FlightLayer.js';
import { Decor } from './decor/Decor.js';
import { Announcements, Notices, Spotlights } from './components/Overlays.js';
import { SeatBubbles } from './components/SeatBubbles.js';
import { joinRoom } from './lib/actions.js';
import { preloadDeck } from './lib/cards.js';
import { loadName, loadToken } from './lib/identity.js';
import { socket } from './lib/socket.js';
import { createSyncQueue, useStore } from './lib/store.js';
import { Home } from './screens/Home.js';
import { Lobby } from './screens/Lobby.js';
import { Table } from './screens/Table.js';

const RIDEAU_FERME = 'circle(0% at 40px 40px)';
const RIDEAU_OUVERT = 'circle(150% at 40px 40px)';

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
  /* Le rideau est un mouvement plein écran : c'est exactement ce que le
     réglage système désigne. Sans cette garde, il resterait le seul geste de
     la table à ne pas l'écouter. */
  const reduit = useReducedMotion() ?? false;
  const rideau = useRef<HTMLDivElement>(null);
  const ecran = !room ? 'home' : room.status === 'lobby' ? 'lobby' : 'table';
  /** L'écran dont le rideau est grand ouvert. */
  const [ouvert, setOuvert] = useState<string | null>(null);

  useEffect(() => {
    const onHash = () => setCode(readCode());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    preloadDeck(deckTheme, DECK);
    // La feuille de style adapte la carte au jeu : le Bistrot dessine ses
    // index dans l'image, il faut masquer ceux du HTML.
    document.documentElement.dataset.deck = deckTheme;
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

  /**
   * Reprise automatique, au chargement comme après une coupure.
   *
   * On ne rejoint tout seul que si l'on a déjà une place à cette table et un
   * pseudo connu. Mais surtout, on **réessaie** : la tentative était unique, et
   * quand elle échouait — le serveur venait d'être recyclé, la table n'était
   * pas encore reprise — le joueur restait devant un écran mort sans que rien
   * ne se passe plus jamais. Or l'échec d'une reprise est le moment où il faut
   * le plus insister : c'est exactement là que la partie est en train de
   * repartir sans lui.
   *
   * Les essais s'espacent, et s'arrêtent après une dizaine de secondes : au
   * delà, ce n'est plus un hoquet, et harceler le serveur n'y changerait rien.
   *
   * Un détail décide de tout : au troisième échec, on **rouvre la connexion**
   * au lieu de réessayer dessus. Tant que le serveur vit en fonctions, chaque
   * connexion peut atterrir sur un processus différent, chacun avec ses propres
   * tables en mémoire. Insister sur le même socket, c'est redemander la même
   * table au même processus qui ne l'a pas, aussi souvent qu'on veut. Rouvrir
   * refait le tirage, et retombe souvent sur celui qui la détient.
   *
   * C'est un pansement, et il est assumé comme tel : il rattrape les
   * conséquences d'un hébergement qui éclate l'état, il ne le recolle pas.
   * Voir `docs/RESEAU.md`.
   */
  useEffect(() => {
    if (!connected || !code) return;
    const name = loadName();
    if (!name || !loadToken(code)) return;

    let alive = true;
    let attempt = 0;
    let reshuffled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const tryJoin = (): void => {
      if (!alive) return;
      void joinRoom(code, name).then((joined) => {
        if (!alive || joined) return;
        attempt += 1;
        if (attempt > 5) return;

        if (attempt === 3 && !reshuffled) {
          // On refait le tirage du processus. La reconnexion déclenche
          // `onConnect`, donc un nouveau `sessionEpoch`, donc une reprise
          // propre : il n'y a rien à replanifier ici.
          reshuffled = true;
          socket.disconnect();
          socket.connect();
          return;
        }
        timer = setTimeout(tryJoin, 400 * attempt + 400);
      });
    };
    tryJoin();

    return () => {
      alive = false;
      if (timer !== null) clearTimeout(timer);
    };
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
      {/* La table de chêne, le tapis et la lampe, sous tous les écrans. */}
      <Decor />
      {/*
        Le rideau de la collection, en deux moitiés : le hub écrase le tube en
        un point, chaque jeu le rouvre à l'inverse. Le point est celui du lien
        de retour, en haut à gauche — d'où l'on vient, et par où l'on repart.
        Un écran qui se substitue à un autre sans geste donne l'impression
        d'avoir rechargé la page.
      */}
      <AnimatePresence mode="wait">
        <motion.div
          key={ecran}
          ref={rideau}
          data-screen-transition
          initial={reduit ? false : { clipPath: RIDEAU_FERME }}
          animate={{ clipPath: RIDEAU_OUVERT }}
          exit={reduit ? {} : { clipPath: [RIDEAU_OUVERT, RIDEAU_FERME] }}
          transition={reduit ? { duration: 0 } : { duration: 0.32, ease: [0.65, 0, 0.35, 1] }}
          // Le rideau ouvert, on le retire. Un `clip-path`, même grand ouvert,
          // fait de l'écran entier un contexte d'empilement : toute la table,
          // fenêtres de fin de donne comprises, était aplatie sous les
          // annonces (« Capot ! » par-dessus le tableau des scores), et le
          // navigateur continuait de découper chaque image.
          onAnimationComplete={(definition) => {
            if (definition && typeof definition === 'object' && 'clipPath' in definition) {
              const el = rideau.current;
              if (el && (definition as { clipPath: unknown }).clipPath === RIDEAU_OUVERT) {
                // Après le dernier rendu de l'animation, qui réécrit la valeur
                // finale juste après ce rappel.
                requestAnimationFrame(() => {
                  el.style.clipPath = 'none';
                });
                setOuvert(ecran);
              }
            }
          }}
          className="absolute inset-0"
        >
          {screen}
        </motion.div>
      </AnimatePresence>
      {/* Les cartes en vol attendent que le rideau soit ouvert : sinon la
          première distribution volait au-dessus d'un écran encore noir. */}
      <FlightLayer masque={!reduit && ouvert !== ecran} />
      <SeatBubbles />
      <Spotlights />
      <Announcements />
      <Notices />
      {!connected && (
        <div
          role="status"
          className="safe-top absolute inset-x-0 top-0 pb-1.5 text-center text-xs font-semibold"
          style={{ background: 'var(--color-error)', color: '#fff', zIndex: Z.system }}
        >
          Connexion perdue — tentative de reconnexion…
        </div>
      )}
    </div>
  );
}
