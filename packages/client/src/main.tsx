import { MotionConfig } from 'motion/react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { App } from './App.js';
import { applyZTokens } from './anim/tokens.js';
// Le cadre commun d'abord, la table ensuite : ses quatre variables sont
// redéfinies dans `index.css`, qui doit donc passer après.
import '@tombp/arcade/arcade.css';
import './styles/index.css';

// La table des calques z, publiée en variables CSS avant le premier rendu.
applyZTokens();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* `reducedMotion="user"` neutralise les animations de transformation pour
        qui a demandé moins de mouvement au niveau système. */}
    <MotionConfig reducedMotion="user">
      <App />
    </MotionConfig>
  </StrictMode>,
);
