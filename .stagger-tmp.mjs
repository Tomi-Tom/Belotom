/**
 * Test decisif du mecanisme "maxDuration 300s coupe tout le monde en meme temps".
 *
 * On ouvre 4 sockets a 60s d'ecart. Deux predictions s'excluent :
 *  - si la coupure est un compteur par connexion (~300s chacun), les 4 coupures
 *    arrivent a 60s d'ecart, dans le meme ordre que les connexions. Alors le
 *    symptome "tous les joueurs coupes EN MEME TEMPS" n'est PAS explique.
 *  - si la coupure est un compteur par invocation partagee, les 4 tombent au
 *    meme instant absolu, avec des durees de vie differentes.
 */
import { io } from 'socket.io-client';

const URL = process.argv[2] ?? 'https://belotom.tombp.fr';
const PATH = process.argv[3] ?? '/api/socket';
const N = Number(process.argv[4] ?? 4);
const GAP = Number(process.argv[5] ?? 60) * 1000;
const RUN = Number(process.argv[6] ?? 700) * 1000;

const t0 = Date.now();
const at = () => ((Date.now() - t0) / 1000).toFixed(1).padStart(6);
const events = [];

function spawn(i) {
  const s = io(URL, { path: PATH, transports: ['websocket'], forceNew: true, reconnection: false });
  let connectedAt = 0;
  let instance = '?';
  s.on('connect', () => {
    connectedAt = Date.now();
    console.log(`${at()}s  S${i} connecte`);
    s.emit('debug:instance', {}, (r) => {
      if (r?.ok) {
        instance = r.data.instance;
        console.log(`${at()}s  S${i} instance=${instance} uptime=${r.data.uptimeSec}s sockets=${r.data.sockets}`);
      }
    });
  });
  s.on('disconnect', (reason) => {
    const lived = connectedAt ? (Date.now() - connectedAt) / 1000 : 0;
    const abs = (Date.now() - t0) / 1000;
    events.push({ i, instance, lived, abs, reason });
    console.log(`${at()}s  S${i} COUPE apres ${lived.toFixed(1)}s  inst=${instance}  (${reason})`);
  });
  return s;
}

const socks = [];
for (let i = 0; i < N; i += 1) setTimeout(() => socks.push(spawn(i)), i * GAP);

setTimeout(() => {
  console.log('\n== bilan ==');
  if (events.length === 0) console.log('aucune coupure observee');
  for (const e of events)
    console.log(`S${e.i}  vie ${e.lived.toFixed(1)}s  coupe a t+${e.abs.toFixed(1)}s  inst=${e.instance}  ${e.reason}`);
  const abs = events.map((e) => e.abs);
  if (abs.length > 1)
    console.log(`\netalement des coupures (max-min) : ${(Math.max(...abs) - Math.min(...abs)).toFixed(1)}s`);
  process.exit(0);
}, RUN);
