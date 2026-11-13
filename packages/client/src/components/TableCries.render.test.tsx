import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BELOTE_PHASES, type GameView, type RoomView, type SyncPayload } from '@belotom/engine';

import { useStore } from '../lib/store.js';
import { FIXTURE_GAME, FIXTURE_ROOM } from '../test/fixtures.js';
import { BeloteAnnonce } from './BeloteAnnonce.js';
import { Spotlights } from './Overlays.js';
import { TableCries, TableSticker } from './TableCries.js';

const game = { ...FIXTURE_GAME, deal: { ...FIXTURE_GAME.deal, trump: 'H', trick: [] } } as GameView;
const room = FIXTURE_ROOM as RoomView;

// Vitest ne charge pas les feuilles de style : on lit celle de l'annonce.
const annonceCss = readFileSync(join(process.cwd(), 'src/styles/belote-annonce.css'), 'utf8');

const envoi = (events: SyncPayload['events']): SyncPayload => ({ room, game, events }) as SyncPayload;
const roi = (): SyncPayload['events'] => [
  { type: 'card-played', seat: 1, card: 'KH' },
  { type: 'belote', seat: 1, step: 'belote' },
];
const dame = (): SyncPayload['events'] => [
  { type: 'card-played', seat: 1, card: 'QH' },
  { type: 'belote', seat: 1, step: 'rebelote' },
];
const annonces = (root: ParentNode) => root.querySelectorAll('[data-annonce-belote]');

describe('<TableCries> — la belote en plein écran', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useStore.getState().reset();
    useStore.setState({ game });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('se déclenche quand le roi s’est posé, montre le roi d’atout et dit qui annonce', () => {
    const { container } = render(<TableCries />);
    act(() => useStore.getState().applyStep(envoi(roi())));
    // Le lecteur d'écran l'apprend tout de suite ; l'écran, une fois la carte posée.
    expect(container.querySelector('[role="status"]')).toHaveTextContent('Denis : belote.');
    expect(annonces(document)).toHaveLength(0);
    act(() => vi.advanceTimersByTime(BELOTE_PHASES.lead));
    const annonce = document.querySelector('[data-annonce-belote="belote"]');
    expect(annonce).not.toBeNull();
    expect(annonce).toHaveAttribute('data-seat', '1');
    expect(annonce).toHaveTextContent('Belote !');
    expect(annonce).toHaveTextContent('Denis annonce');
    expect(annonce).toHaveTextContent('Roi de cœur');
    expect(annonce).not.toHaveTextContent('Dame');
    // Pas de « +20 » à la belote : les points ne sont acquis qu'à la rebelote.
    expect(annonce).not.toHaveTextContent('+20');
    expect(container.querySelector('[role="status"]')).not.toHaveTextContent('20 points');
  });

  it('dit « Tu annonces » quand c’est moi', () => {
    const { container } = render(<TableCries />);
    act(() =>
      useStore.getState().applyStep(
        envoi([
          { type: 'card-played', seat: 0, card: 'KH' },
          { type: 'belote', seat: 0, step: 'belote' },
        ]),
      ),
    );
    act(() => vi.advanceTimersByTime(BELOTE_PHASES.lead));
    expect(document.querySelector('[data-annonce-belote]')).toHaveTextContent('Tu annonces');
  });

  it('la rebelote complète la belote : la dame, les deux mots, « +20 points »', () => {
    const { container } = render(<TableCries />);
    act(() => useStore.getState().applyStep(envoi(dame())));
    act(() => vi.advanceTimersByTime(BELOTE_PHASES.lead));
    const annonce = document.querySelector('[data-annonce-belote="rebelote"]');
    expect(annonce).toHaveTextContent('Belote !');
    expect(annonce).toHaveTextContent('Rebelote !');
    expect(annonce).toHaveTextContent('Roi de cœur');
    expect(annonce).toHaveTextContent('Dame de cœur');
    expect(annonce).toHaveTextContent('+20 points');
    expect(container.querySelector('[role="status"]')).toHaveTextContent(
      'Denis : rebelote. 20 points pour Denis et Bruno.',
    );
  });

  it('file : la rebelote attend que la belote ait fini, jamais les deux à la fois', () => {
    const { container } = render(<TableCries />);
    act(() => useStore.getState().applyStep(envoi(roi())));
    act(() => useStore.getState().applyStep(envoi(dame())));
    act(() => vi.advanceTimersByTime(BELOTE_PHASES.lead));
    expect(annonces(document)).toHaveLength(1);
    expect(annonces(document)[0]).toHaveAttribute('data-annonce-belote', 'belote');
    // Le lecteur d'écran lit l'annonce montrée, pas celle qui attend.
    expect(container.querySelector('[role="status"]')).toHaveTextContent('Denis : belote.');

    act(() => vi.advanceTimersByTime(BELOTE_PHASES.belote - 1));
    expect(annonces(document)).toHaveLength(1);
    act(() => vi.advanceTimersByTime(1));
    expect(annonces(document)).toHaveLength(0);
    act(() => vi.advanceTimersByTime(BELOTE_PHASES.lead));
    expect(annonces(document)).toHaveLength(1);
    expect(annonces(document)[0]).toHaveAttribute('data-annonce-belote', 'rebelote');
    act(() => vi.advanceTimersByTime(BELOTE_PHASES.rebelote));
    expect(annonces(document)).toHaveLength(0);
    expect(useStore.getState().beloteBeats).toEqual([]);
  });

  it('ne s’affiche qu’une fois : ni pastille centrale, ni tampon au siège', () => {
    const { container } = render(
      <>
        <TableCries />
        <Spotlights />
      </>,
    );
    act(() => useStore.getState().applyStep(envoi(roi())));
    act(() => vi.advanceTimersByTime(BELOTE_PHASES.lead));
    expect(useStore.getState().announcements.filter((a) => a.kind === 'spotlight')).toEqual([]);
    expect(annonces(document)).toHaveLength(1);
    expect(container.querySelectorAll('[data-cry]')).toHaveLength(0);
    expect(container.querySelectorAll('.cry')).toHaveLength(0);
  });

  it('ne capte aucun clic et n’offre rien à passer', () => {
    const clic = vi.fn();
    const { container } = render(
      <>
        <button type="button" onClick={clic}>
          Jouer le valet
        </button>
        <TableCries />
      </>,
    );
    act(() => useStore.getState().applyStep(envoi(dame())));
    act(() => vi.advanceTimersByTime(BELOTE_PHASES.lead));
    const annonce = document.querySelector('[data-annonce-belote]')!;
    expect(annonce).toHaveAttribute('aria-hidden', 'true');
    expect(annonce.querySelectorAll('button, a, input, [tabindex], [role="button"]')).toHaveLength(0);
    expect(screen.queryByRole('button', { name: /passer|continuer/i })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Jouer le valet' }));
    expect(clic).toHaveBeenCalledTimes(1);
    // La feuille de style laisse passer les clics, sur l'annonce et dedans.
    expect(annonceCss).toMatch(/\.annonce \{[^}]*pointer-events: none;/);
    expect(annonceCss).toMatch(/\.annonce \* \{\s*pointer-events: none;/);
    expect(container.querySelector('[data-table-cries]')).toHaveClass('pointer-events-none');
  });

  it('une nouvelle donne efface ce qui restait', () => {
    act(() => useStore.getState().applyStep(envoi(roi())));
    act(() =>
      useStore
        .getState()
        .applyStep(envoi([{ type: 'deal-start', dealer: 0, turnedCard: '8C' }] as SyncPayload['events'])),
    );
    expect(useStore.getState().beloteBeats).toEqual([]);
  });
});

describe('<BeloteAnnonce> — mouvement réduit', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('pose l’état final tout de suite, sans rayons ni secousse, et garde la même durée', () => {
    vi.useFakeTimers();
    const onDone = vi.fn();
    const { container } = render(
      <BeloteAnnonce
        beat={{ id: 7, seat: 2, step: 'rebelote', trump: 'S', name: 'Bruno', speech: '' }}
        moi={false}
        reduced
        onDone={onDone}
      />,
    );
    act(() => vi.advanceTimersByTime(BELOTE_PHASES.lead));
    const annonce = document.querySelector('[data-annonce-belote="rebelote"]');
    expect(annonce).toHaveAttribute('data-reduced', 'true');
    // Tout est déjà là : le roi, la dame, les deux mots, le « +20 ».
    expect(annonce).toHaveTextContent('Roi de pique');
    expect(annonce).toHaveTextContent('Dame de pique');
    expect(annonce).toHaveTextContent('Belote !');
    expect(annonce).toHaveTextContent('Rebelote !');
    expect(annonce).toHaveTextContent('+20 points');
    // La feuille coupe rayons, gerbe, éclair et toute animation de la scène.
    expect(annonceCss).toMatch(/\.annonce\[data-reduced\] \.annonce__rayons/);
    expect(annonceCss).toMatch(/\.annonce\[data-reduced\] \.annonce__scene \*[^{]*\{\s*animation: none !important;/);
    act(() => vi.advanceTimersByTime(BELOTE_PHASES.rebelote - 1));
    expect(onDone).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(onDone).toHaveBeenCalledWith(7);
  });
});

describe('<TableSticker> — les autres cris', () => {
  afterEach(() => {
    vi.useRealTimers();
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
