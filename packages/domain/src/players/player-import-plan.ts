import { buildBracketNameKey } from '../brackets/bracket-configuration';
import { findRegistrationConflict, type RegistrableBracket } from '../brackets/registration-policy';
import type { BracketStatus } from '../brackets/bracket-configuration';
import type { MultiBracketPolicy } from '../tournaments/tournament-configuration';
import type { CsvParseResult, CsvPlayerRow, CsvSyntaxErrorCode } from './player-csv';
import { buildPlayerKey } from './player-rules';

export interface ImportableBracket extends RegistrableBracket {
  readonly name: string;
  readonly status: BracketStatus;
}

export type ImportLineErrorCode =
  | CsvSyntaxErrorCode
  | 'UNKNOWN_BRACKET'
  | 'BRACKET_NOT_OPEN'
  | 'DUPLICATE_IN_FILE'
  | 'PLAYER_ALREADY_EXISTS'
  | 'POLICY_CONFLICT';

export interface ImportLineError {
  readonly lineNumber: number;
  readonly code: ImportLineErrorCode;
  readonly detail: string | null;
}

export interface PlannedPlayer {
  readonly lineNumber: number;
  readonly lastName: string;
  readonly firstName: string;
  readonly rating: number;
  readonly bracketIds: readonly string[];
}

export interface PlayerImportPlan {
  readonly players: readonly PlannedPlayer[];
  readonly errors: readonly ImportLineError[];
  /** Vrai quand chaque erreur est un conflit de politique multi-tableaux que le juge-arbitre peut forcer. */
  readonly hasOnlyForceableErrors: boolean;
}

export interface PlayerImportContext {
  readonly policy: MultiBracketPolicy;
  readonly brackets: readonly ImportableBracket[];
  readonly existingPlayerKeys: ReadonlySet<string>;
  readonly shouldForcePolicyConflicts: boolean;
}

/**
 * Valide un fichier déjà lu : tableaux connus et ouverts, joueurs ni en double ni déjà inscrits au tournoi,
 * politique multi-tableaux respectée (sauf si le juge-arbitre force). L'import est tout ou rien :
 * le plan ne contient des joueurs à créer que si `errors` est vide.
 */
export function planPlayerImport(
  parsedFile: CsvParseResult,
  context: PlayerImportContext,
): PlayerImportPlan {
  const bracketsByNameKey = new Map(
    context.brackets.map((bracket) => [buildBracketNameKey(bracket.name), bracket]),
  );
  const seenPlayerKeys = new Set<string>();
  const players: PlannedPlayer[] = [];
  const errors: ImportLineError[] = parsedFile.errors.map((error) => ({
    lineNumber: error.lineNumber,
    code: error.code,
    detail: null,
  }));

  for (const row of parsedFile.rows) {
    const rowErrors = findRowErrors(row, context, seenPlayerKeys);
    const resolution = resolveBrackets(row, bracketsByNameKey, context);
    errors.push(...rowErrors, ...resolution.errors);
    players.push(toPlannedPlayer(row, resolution.bracketIds));
  }
  const sortedErrors = [...errors].sort((first, second) => first.lineNumber - second.lineNumber);
  return {
    players: sortedErrors.length === 0 ? players : [],
    errors: sortedErrors,
    hasOnlyForceableErrors:
      sortedErrors.length > 0 && sortedErrors.every((error) => error.code === 'POLICY_CONFLICT'),
  };
}

function findRowErrors(
  row: CsvPlayerRow,
  context: PlayerImportContext,
  seenPlayerKeys: Set<string>,
): ImportLineError[] {
  const key = buildPlayerKey(row.firstName, row.lastName);
  if (context.existingPlayerKeys.has(key)) {
    return [{ lineNumber: row.lineNumber, code: 'PLAYER_ALREADY_EXISTS', detail: null }];
  }
  if (seenPlayerKeys.has(key)) {
    return [{ lineNumber: row.lineNumber, code: 'DUPLICATE_IN_FILE', detail: null }];
  }
  seenPlayerKeys.add(key);
  return [];
}

function resolveBrackets(
  row: CsvPlayerRow,
  bracketsByNameKey: ReadonlyMap<string, ImportableBracket>,
  context: PlayerImportContext,
): { bracketIds: string[]; errors: ImportLineError[] } {
  const joinedBrackets: ImportableBracket[] = [];
  const errors: ImportLineError[] = [];
  for (const bracketName of row.bracketNames) {
    const bracket = bracketsByNameKey.get(buildBracketNameKey(bracketName));
    const error = findBracketError(row.lineNumber, bracketName, bracket, joinedBrackets, context);
    if (error !== null) {
      errors.push(error);
    } else if (bracket !== undefined && !joinedBrackets.includes(bracket)) {
      joinedBrackets.push(bracket);
    }
  }
  return { bracketIds: joinedBrackets.map((bracket) => bracket.id), errors };
}

function findBracketError(
  lineNumber: number,
  bracketName: string,
  bracket: ImportableBracket | undefined,
  joinedBrackets: readonly ImportableBracket[],
  context: PlayerImportContext,
): ImportLineError | null {
  if (bracket === undefined) {
    return { lineNumber, code: 'UNKNOWN_BRACKET', detail: bracketName };
  }
  if (bracket.status !== 'BROUILLON') {
    return { lineNumber, code: 'BRACKET_NOT_OPEN', detail: bracket.name };
  }
  if (joinedBrackets.includes(bracket) || context.shouldForcePolicyConflicts) {
    return null;
  }
  const conflict = findRegistrationConflict(context.policy, joinedBrackets, bracket);
  return conflict === null ? null : { lineNumber, code: 'POLICY_CONFLICT', detail: conflict.kind };
}

function toPlannedPlayer(row: CsvPlayerRow, bracketIds: readonly string[]): PlannedPlayer {
  return {
    lineNumber: row.lineNumber,
    lastName: row.lastName,
    firstName: row.firstName,
    rating: row.rating,
    bracketIds,
  };
}
