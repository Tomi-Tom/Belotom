import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { useStore } from '../lib/store.js';
import { FIXTURE_GAME, FIXTURE_ROOM } from '../test/fixtures.js';
import { Table } from './Table.js';

describe('<Table> — aide en filigrane', () => {
  it('affiche l’ordre des cartes en filigrane à la première donne', () => {
    useStore.setState({ game: { ...FIXTURE_GAME, dealNumber: 1 }, playerId: 'p0' });
    render(<Table room={FIXTURE_ROOM} />);
    expect(screen.getByText(/ordre.*atout/i)).toBeInTheDocument();
  });

  it('n’affiche plus le filigrane à partir de la quatrième donne', () => {
    useStore.setState({ game: { ...FIXTURE_GAME, dealNumber: 4 }, playerId: 'p0' });
    render(<Table room={FIXTURE_ROOM} />);
    expect(screen.queryByText(/ordre.*atout/i)).not.toBeInTheDocument();
  });
});
