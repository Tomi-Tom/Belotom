/** Identité locale : pseudo mémorisé et jeton de reconnexion par table. */

const NAME_KEY = 'belotom.name';
const TOKENS_KEY = 'belotom.tokens';
const DECK_KEY = 'belotom.deck';

/**
 * Le jeu de cartes. « Le Bistrot » est le jeu de la maison : un jeu
 * publicitaire de café en quatre encres, figures du portrait de Paris (1853).
 */
export type DeckTheme = 'bistrot' | 'classic' | 'four';

const THEMES: readonly DeckTheme[] = ['bistrot', 'classic', 'four'];

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Navigation privée ou stockage plein : l'application reste utilisable,
    // seule la reconnexion automatique est perdue.
  }
}

export function loadName(): string {
  return read<string>(NAME_KEY, '');
}

export function saveName(name: string): void {
  write(NAME_KEY, name);
}

/** Jeton de reconnexion d'une table : secret, il ne sert qu'à reprendre sa place. */
export function loadToken(code: string): string | undefined {
  return read<Record<string, string>>(TOKENS_KEY, {})[code.toUpperCase()];
}

export function saveToken(code: string, token: string): void {
  const all = read<Record<string, string>>(TOKENS_KEY, {});
  all[code.toUpperCase()] = token;
  write(TOKENS_KEY, all);
}

export function loadDeckTheme(): DeckTheme {
  const theme = read<DeckTheme>(DECK_KEY, 'bistrot');
  return THEMES.includes(theme) ? theme : 'bistrot';
}

export function saveDeckTheme(theme: DeckTheme): void {
  write(DECK_KEY, theme);
}
