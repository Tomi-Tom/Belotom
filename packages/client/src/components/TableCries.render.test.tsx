import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { GameView, RoomView, SyncPayload } from '@belotom/engine';

import { CRY } from '../anim/tokens.js';
import { useStore } from '../lib/store.js';
import { FIXTURE_GAME, FIXTURE_ROOM } from '../test/fixtures.js';
import { Spotlights } from './Overlays.js';
import { BeloteStamp, TableCries, TableSticker } from './TableCries.js';

const game = { ...FIXTURE_GAME, deal: { ...FIXTURE_GAME.deal, trump: 'H', trick: [] } } as GameView;
const room = FIXTURE_ROOM as RoomView;

const envoi = (events: SyncPayload['events']): SyncPayload => ({ room, game, events }) as SyncPayload;

describe('<TableCries> — le coup de tampon de la belote', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useStore.getState().reset();
    useStore.setState({ game });
  });
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  it('se déclenche à la belote, au siège qui annonce, et dit qui annonce', () => {
    const { container } = render(<TableCries />);
    act(() =>
      useStore.getState().applyStep(
        envoi([
          { type: 'card-played', seat: 1, card: 'KH' },
          { type: 'belote', seat: 1, step: 'belote' },
        ]),
      ),
    );
    const stamp = container.querySelector('[data-cry="belote"]');
    expect(stamp).not.toBeNull();
    expect(stamp).toHaveAttribute('data-seat', '1');
    expect(stamp).toHaveTextContent('Belote !');
    // Pas de « +20 » à la belote : les points ne sont acquis qu'à la rebelote.
    expect(container.querySelector('.cry-coin')).toBeNull();
    expect(container.querySelector('[role="status"]')).toHaveTextContent('Denis : belote.');
  });

  it('ne capte aucun clic', () => {
    const { container } = render(<TableCries />);
    expect(container.querySelector('[data-table-cries]')).toHaveClass('pointer-events-none');
  });

  it('ne s’affiche qu’une fois : plus de pastille centrale « Belote ! »', () => {
    const { container } = render(
      <>
        <TableCries />
        <Spotlights />
      </>,
    );
    act(() => useStore.getState().applyStep(envoi([{ type: 'belote', seat: 1, step: 'belote' }])));
    expect(useStore.getState().announcements.filter((a) => a.kind === 'spotlight')).toEqual([]);
    expect(container.querySelectorAll('[data-cry]')).toHaveLength(1);
  });

  it('la rebelote complète la belote encore à l’écran au lieu de s’y ajouter', () => {
    const { container } = render(<TableCries />);
    act(() => useStore.getState().applyStep(envoi([{ type: 'belote', seat: 1, step: 'belote' }])));
    act(() => vi.advanceTimersByTime(900));
    act(() => useStore.getState().applyStep(envoi([{ type: 'belote', seat: 1, step: 'rebelote' }])));
    const cries = container.querySelectorAll('[data-cry]');
    expect(cries).toHaveLength(1);
    expect(cries[0]).toHaveAttribute('data-cry', 'rebelote');
    expect(cries[0]).toHaveTextContent('Rebelote !');
    expect(cries[0]).toHaveTextContent('+20');
    expect(container.querySelector('[role="status"]')).toHaveTextContent(
      'Denis : rebelote. 20 points pour Denis et Bruno.',
    );
  });

  it('s’efface seul, sans rien attendre du joueur', () => {
    const { container } = render(<TableCries />);
    act(() => useStore.getState().applyStep(envoi([{ type: 'belote', seat: 1, step: 'belote' }])));
    act(() => vi.advanceTimersByTime(CRY.delay + CRY.belote - 1));
    expect(container.querySelector('[data-cry]')).not.toBeNull();
    act(() => vi.advanceTimersByTime(1));
    expect(container.querySelector('[data-cry]')).toBeNull();
    expect(useStore.getState().beloteBeats).toEqual([]);
  });

  it('une nouvelle donne efface ce qui restait', () => {
    act(() => useStore.getState().applyStep(envoi([{ type: 'belote', seat: 1, step: 'belote' }])));
    act(() =>
      useStore.getState().applyStep(envoi([{ type: 'deal-start', dealer: 0, turnedCard: '8C' }] as SyncPayload['events'])),
    );
    expect(useStore.getState().beloteBeats).toEqual([]);
  });
});

describe('<BeloteStamp> — mouvement réduit', () => {
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  it('pose l’état final directement, garde le même temps et ne bloque rien', () => {
    vi.useFakeTimers();
    const onDone = vi.fn();
    const layer = { current: document.createElement('div') };
    const { container } = render(
      <BeloteStamp
        beat={{ id: 7, seat: 2, step: 'rebelote', trump: 'S', speech: '' }}
        reduced
        layer={layer}
        onDone={onDone}
      />,
    );
    const stamp = container.querySelector('[data-cry="rebelote"]');
    expect(stamp).toHaveAttribute('data-reduced', 'true');
    // Tout est déjà là : le roi, la dame, les deux mots, le « +20 ».
    expect(stamp?.querySelectorAll('.cry-figure')).toHaveLength(2);
    expect(stamp).toHaveTextContent('Belote !');
    expect(stamp).toHaveTextContent('Rebelote !');
    expect(stamp).toHaveTextContent('+20');
    act(() => vi.advanceTimersByTime(CRY.delay + CRY.rebelote));
    expect(onDone).toHaveBeenCalledWith(7);
  });
});

describe('<TableSticker> — les autres cris', () => {
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  it.each([
    ['coupe', 'Coupé !'],
    ['surcoupe', 'Surcoupe !'],
    ['dix-de-der', 'Dix de der'],
    ['capot', 'Capot !'],
  ] as const)('« %s » dit %s puis s’efface', (kind, text) => {
    vi.useFakeTimers();
    const onDone = vi.fn();
    const layer = { current: document.createElement('div') };
    const { container } = render(
      <TableSticker sticker={{ id: 3, kind, seat: kind === 'capot' ? null : 1, speech: '' }} reduced={false} layer={layer} onDone={onDone} />,
    );
    expect(container.querySelector(`[data-cry="${kind}"]`)).toHaveTextContent(text);
    act(() => vi.advanceTimersByTime(3000));
    expect(onDone).toHaveBeenCalledWith(3);
  });
});
