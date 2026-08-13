/** Identité locale : pseudo mémorisé et jeton de reconnexion par table. */

const NAME_KEY = 'belotom.name';
const PLAYERS_KEY = 'belotom.players';
const DECK_KEY = 'belotom.deck';

export type DeckTheme = 'classic' | 'four';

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

export function loadPlayerId(code: string): string | undefined {
  return read<Record<string, string>>(PLAYERS_KEY, {})[code.toUpperCase()];
}

export function savePlayerId(code: string, playerId: string): void {
  const all = read<Record<string, string>>(PLAYERS_KEY, {});
  all[code.toUpperCase()] = playerId;
  write(PLAYERS_KEY, all);
}

export function loadDeckTheme(): DeckTheme {
  return read<DeckTheme>(DECK_KEY, 'classic');
}

export function saveDeckTheme(theme: DeckTheme): void {
  write(DECK_KEY, theme);
}
