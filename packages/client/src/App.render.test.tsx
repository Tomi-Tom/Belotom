import { render, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { App } from './App.js';

describe('<App> — transition', () => {
  it('enveloppe l’écran actif dans un conteneur de transition partagé', () => {
    render(<App />);
    expect(document.querySelector('[data-screen-transition]')).toBeInTheDocument();
  });
});

describe('<App> — le rideau ne reste pas', () => {
  it('retire le clip-path une fois le rideau ouvert', async () => {
    render(<App />);
    const ecran = document.querySelector<HTMLElement>('[data-screen-transition]')!;
    await waitFor(() => expect(ecran.style.clipPath).toBe('none'), { timeout: 2000 });
  });
});
