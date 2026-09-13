import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// Sans `globals: true`, Testing Library ne trouve pas `afterEach` et ne
// démonte rien entre deux tests : le second verrait encore le rendu du
// premier, et « le code de la table » existerait deux fois.
afterEach(cleanup);
