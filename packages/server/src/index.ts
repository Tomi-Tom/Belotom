/** Démarrage autonome : un port, un process. */

import { createBelotomServer } from './app.js';

const PORT = Number(process.env.PORT ?? 3001);

createBelotomServer().listen(PORT, () => {
  console.log(`Belotom écoute sur http://localhost:${PORT}`);
});
