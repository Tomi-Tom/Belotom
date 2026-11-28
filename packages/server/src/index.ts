/** Le salon local, pour le développement : `PORT` (3001 par défaut). */

import { CHANNEL_PATH } from '@belotom/engine';

import { createBelotomServer } from './ws-node.js';

const PORT = Number(process.env.PORT ?? 3001);

createBelotomServer().listen(PORT, () => {
  console.log(`Le salon de Belotom écoute sur ws://localhost:${String(PORT)}${CHANNEL_PATH}`);
});
