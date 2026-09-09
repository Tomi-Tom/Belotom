import { describe, expect, it } from 'vitest';

describe('socle de rendu', () => {
  it('expose un document, comme un navigateur', () => {
    expect(typeof document).toBe('object');
    document.body.innerHTML = '<button>Jouer</button>';
    expect(document.querySelector('button')?.textContent).toBe('Jouer');
  });
});
