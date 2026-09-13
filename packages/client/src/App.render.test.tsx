import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { App } from './App.js';

describe('<App> — transition', () => {
  it('enveloppe l’écran actif dans un conteneur de transition partagé', () => {
    render(<App />);
    expect(document.querySelector('[data-screen-transition]')).toBeInTheDocument();
  });
});
