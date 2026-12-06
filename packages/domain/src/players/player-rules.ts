export type PlayerGlobalStatus = 'PRESENT' | 'ABSENT' | 'FORFAIT';

export interface PlayerIdentity {
  readonly firstName: string;
  readonly lastName: string;
  readonly rating: number;
}

export type PlayerViolation =
  'FIRST_NAME_REQUIRED' | 'LAST_NAME_REQUIRED' | 'NAME_TOO_LONG' | 'RATING_INVALID';

export const MAX_PLAYER_NAME_LENGTH = 80;
export const DEFAULT_PLAYER_RATING = 0;

/** Retourne chaque règle violée par l'identité d'un joueur ; une liste vide signifie qu'elle est valide. */
export function findPlayerViolations(player: PlayerIdentity): PlayerViolation[] {
  return [
    ...(normalizePersonName(player.firstName).length === 0
      ? (['FIRST_NAME_REQUIRED'] as const)
      : []),
    ...(normalizePersonName(player.lastName).length === 0 ? (['LAST_NAME_REQUIRED'] as const) : []),
    ...(isAnyNameTooLong(player) ? (['NAME_TOO_LONG'] as const) : []),
    ...(isRatingValid(player.rating) ? [] : (['RATING_INVALID'] as const)),
  ];
}

/** Supprime les espaces en début, en fin et les espaces multiples d'un nom. */
export function normalizePersonName(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

/** Clé d'identité d'un joueur, insensible à la casse, aux accents et aux espaces multiples. */
export function buildPlayerKey(firstName: string, lastName: string): string {
  const fold = (name: string) =>
    normalizePersonName(name)
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .toLowerCase();
  return `${fold(lastName)}|${fold(firstName)}`;
}

function isAnyNameTooLong(player: PlayerIdentity): boolean {
  return [player.firstName, player.lastName].some(
    (name) => normalizePersonName(name).length > MAX_PLAYER_NAME_LENGTH,
  );
}

function isRatingValid(rating: number): boolean {
  return Number.isInteger(rating) && rating >= 0;
}
