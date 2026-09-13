/**
 * Un bruitage ne se vérifie pas à l'oreille dans un test : la seule chose
 * qu'on puisse honnêtement affirmer, c'est qu'un son a été *demandé* — un
 * oscillateur créé, branché, démarré. Le reste se règle à l'oreille.
 */

import { describe, expect, it, vi } from 'vitest';

import { claque } from './bruitages.js';

describe('bruitages', () => {
  it('claque() crée un oscillateur et le démarre', () => {
    const start = vi.fn();
    const parametre = () => ({
      value: 0,
      setValueAtTime: vi.fn(),
      linearRampToValueAtTime: vi.fn(),
      exponentialRampToValueAtTime: vi.fn(),
      setTargetAtTime: vi.fn(),
    });
    const noeud = () => ({
      connect: vi.fn(),
      start,
      stop: vi.fn(),
      type: '',
      frequency: parametre(),
      gain: parametre(),
      buffer: null,
    });
    const ctx = {
      state: 'running',
      currentTime: 0,
      destination: {},
      sampleRate: 48_000,
      createOscillator: noeud,
      createGain: noeud,
      createBiquadFilter: noeud,
      createBufferSource: noeud,
      createBuffer: (canaux: number, longueur: number) => ({
        numberOfChannels: canaux,
        length: longueur,
        getChannelData: () => new Float32Array(longueur),
      }),
      resume: () => Promise.resolve(),
    } as unknown as AudioContext;
    vi.stubGlobal(
      'AudioContext',
      vi.fn(() => ctx),
    );

    claque();

    expect(start).toHaveBeenCalled();
  });
});
