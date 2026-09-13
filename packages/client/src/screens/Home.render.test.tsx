import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Home } from './Home.js';

describe('<Home>', () => {
  it('propose 501 points par défaut, pas 1000', () => {
    render(<Home initialCode="" />);
    const selected = screen.getByRole('button', { name: '501' });
    expect(selected).toHaveStyle({ background: 'var(--gold)' });
  });
});
