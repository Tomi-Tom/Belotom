/**
 * Robots externes, pour éprouver le chemin réseau.
 *
 * Le jeu sait installer des robots lui-même depuis le salon : ce script sert
 * surtout à charger une table déployée depuis l'extérieur, avec de vraies
 * connexions sur le canal. Il rejoue la même logique de décision que les
 * robots internes, pour ne pas entretenir deux cerveaux.
 *
 * Usage : `npm run bots -w @belotom/server -- ABCD [nombre]`
 * (`BOTS_URL=wss://…/ws` pour viser le Worker plutôt que le salon local).
 */

import {
  CHANNEL_PATH,
  chooseBid,
  chooseCard,
  displayHold,
  thinkingDelay,
  type Channel,
  type SyncPayload,
} from '@belotom/engine';

import { openChannel } from './canal-node.js';

const URL = process.env.BOTS_URL ?? `ws://localhost:3001${CHANNEL_PATH}`;
const NAMES = ['Robert', 'Ginette', 'Marcel', 'Odette'];

async function spawn(code: string, name: string): Promise<void> {
  const channel: Channel = openChannel(URL);
  while (!channel.connected) await new Promise((resolve) => setTimeout(resolve, 25));
  const emit = (event: string, payload: unknown) => channel.request(event, payload);
  await emit('room:join', { code, name });
  console.log(`${name} a rejoint la table ${code}`);

  let acting = false;
  channel.on('sync', (payload: SyncPayload) => {
    const game = payload.game;
    if (!game || acting) return;

    if (game.deal.phase === 'over' && payload.room.status === 'playing') {
      acting = true;
      setTimeout(() => {
        void emit('game:ready', {}).catch(() => undefined);
        acting = false;
      }, 1500);
      return;
    }
    if (game.deal.turn !== game.seat || game.deal.phase === 'over') return;

    acting = true;
    // Comme les robots du serveur : on décide l'enchère d'abord, pour que le
    // temps de réflexion lui corresponde, et on attend que le tapis soit lisible.
    const bid = game.deal.phase === 'bidding' ? chooseBid(game) : null;
    const kind = bid ? bid.action : game.playable.length <= 1 ? 'forced' : 'play';
    setTimeout(() => {
      const action = bid
        ? emit('game:bid', bid)
        : emit('game:play', { card: chooseCard(game) });
      void action.catch((error: Error) => console.error(`${name} : ${error.message}`));
      acting = false;
    }, displayHold(payload.events) + thinkingDelay(Math.random, kind));
  });

  channel.on('notice', (payload) => console.log(`${name} · ${payload.message}`));
}

async function main(): Promise<void> {
  const code = process.argv[2];
  if (!code) {
    console.error('Usage : npm run bots -w @belotom/server -- CODE [nombre]');
    process.exit(1);
  }
  const count = Number(process.argv[3] ?? 3);
  for (let index = 0; index < count; index += 1) {
    await spawn(code.toUpperCase(), NAMES[index % NAMES.length]!);
  }
}

void main();
