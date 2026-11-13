import { MotionConfig } from 'motion/react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { App } from './App.js';
import { useFlights } from './anim/flight.js';
import { applyZTokens } from './anim/tokens.js';
import { useStore } from './lib/store.js';
import { qualite } from './lib/qualite/index.js';
import { armerPremierGeste } from './audio/bruitages.js';
// Le cadre commun d'abord, la table ensuite : ses quatre variables sont
// redéfinies dans `index.css`, qui doit donc passer après.
import '@tombp/arcade/arcade.css';
import './styles/index.css';

// La table des calques z, publiée en variables CSS avant le premier rendu.
applyZTokens();

/*
 * Le palier de rendu : estimé tout de suite, mesuré une seconde et demie plus
 * tard (le décor se cuit pendant ce temps), surveillé ensuite. Un changement
 * décidé par l'automatique attend que la table soit calme : aucune carte en
 * vol, aucun pli en train d'être ramassé.
 */
qualite({
  estCalme: () =>
    useFlights.getState().flights.length === 0 &&
    document.querySelector('[data-collecting="true"]') === null &&
    useStore.getState().beloteBeats.length === 0,
}).demarrer();
// Build de mesure (`vite build --mode mesure`) : la page de mesure injecte une
// belote dans la file pour la filmer et la chronométrer. Absent du vrai build.
if (import.meta.env.MODE === 'mesure') {
  (window as unknown as { __belotomStore?: typeof useStore }).__belotomStore = useStore;
}

// Aucun son n'est chargé à l'accueil : le premier appui ouvre la salle.
armerPremierGeste();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* `reducedMotion="user"` neutralise les animations de transformation pour
        qui a demandé moins de mouvement au niveau système. */}
    <MotionConfig reducedMotion="user">
      <App />
    </MotionConfig>
  </StrictMode>,
);
