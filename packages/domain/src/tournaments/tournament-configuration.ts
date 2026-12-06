export const MIN_TABLE_COUNT = 1;
export const MAX_TABLE_COUNT = 64;
export const MAX_TOURNAMENT_NAME_LENGTH = 120;

export type MultiBracketPolicy =
  | { readonly kind: 'UNLIMITED' }
  | { readonly kind: 'MAX_N'; readonly maximumBracketsPerPlayer: number }
  | { readonly kind: 'EXCLUSIVE_GROUPS' };

export type ScoreEntryMode = 'QR_CODE' | 'PAPER_SHEET' | 'HYBRID';

export interface TournamentConfiguration {
  readonly name: string;
  readonly date: string;
  readonly tableCount: number;
  readonly multiBracketPolicy: MultiBracketPolicy;
  readonly scoreEntryMode: ScoreEntryMode;
}

export type TournamentConfigurationViolation =
  | 'NAME_REQUIRED'
  | 'NAME_TOO_LONG'
  | 'DATE_INVALID'
  | 'TABLE_COUNT_OUT_OF_RANGE'
  | 'MAXIMUM_BRACKETS_PER_PLAYER_INVALID';

/** Retourne chaque règle de configuration violée ; une liste vide signifie une configuration valide. */
export function findTournamentConfigurationViolations(
  configuration: TournamentConfiguration,
): TournamentConfigurationViolation[] {
  const violations: TournamentConfigurationViolation[] = [
    ...findNameViolations(configuration.name),
    ...(isValidIsoDate(configuration.date) ? [] : ['DATE_INVALID' as const]),
    ...(isTableCountInRange(configuration.tableCount) ? [] : ['TABLE_COUNT_OUT_OF_RANGE' as const]),
    ...findMultiBracketPolicyViolations(configuration.multiBracketPolicy),
  ];
  return violations;
}

/** Retourne les numéros de table de 1 à `tableCount`. */
export function buildTableNumbers(tableCount: number): number[] {
  return Array.from({ length: tableCount }, (_unused, index) => index + 1);
}

/** Retourne le libellé d'affichage d'une table, par exemple `T07`. */
export function formatTableLabel(tableNumber: number): string {
  return `T${String(tableNumber).padStart(2, '0')}`;
}

function findNameViolations(name: string): TournamentConfigurationViolation[] {
  const trimmedName = name.trim();
  if (trimmedName.length === 0) {
    return ['NAME_REQUIRED'];
  }
  return trimmedName.length > MAX_TOURNAMENT_NAME_LENGTH ? ['NAME_TOO_LONG'] : [];
}

function isTableCountInRange(tableCount: number): boolean {
  return (
    Number.isInteger(tableCount) && tableCount >= MIN_TABLE_COUNT && tableCount <= MAX_TABLE_COUNT
  );
}

function findMultiBracketPolicyViolations(
  policy: MultiBracketPolicy,
): TournamentConfigurationViolation[] {
  if (policy.kind !== 'MAX_N') {
    return [];
  }
  const isMaximumValid =
    Number.isInteger(policy.maximumBracketsPerPlayer) && policy.maximumBracketsPerPlayer >= 1;
  return isMaximumValid ? [] : ['MAXIMUM_BRACKETS_PER_PLAYER_INVALID'];
}

function isValidIsoDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (match === null) {
    return false;
  }
  const [year, month, day] = match.slice(1).map(Number) as [number, number, number];
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}
