import type { SetScoreResponse } from '@tablo/contracts';
import {
  type MatchScoreRules,
  type MatchScoreViolation,
  type MatchSide,
  type SetScoreViolation,
  determineWinnerSide,
  findMatchScoreViolations,
  parseMatchScoreViolation,
} from '@tablo/domain';
import { formatSetsScore } from '../../core/room/match-format.helper';

export interface SetRowInput {
  readonly player1Points: string;
  readonly player2Points: string;
}

export interface SetFormState {
  /** Message de chaque ligne, `null` quand la ligne est correcte ou pas encore saisie. */
  readonly rowMessages: readonly (string | null)[];
  /** Numéros (à partir de 1) des lignes à compléter avant l'envoi. */
  readonly incompleteRowNumbers: readonly number[];
  /** Règle du match non respectée par l'ensemble des manches, quand toutes les lignes sont saisies. */
  readonly formMessage: string | null;
  /** Manches prêtes à envoyer ; `null` tant que le score n'est pas complet et valide. */
  readonly sets: readonly SetScoreResponse[] | null;
  readonly winnerSide: MatchSide | null;
  readonly setsWonLabel: string | null;
}

export interface ServerViolationMessages {
  readonly rowMessages: ReadonlyMap<number, string>;
  readonly formMessages: readonly string[];
}

type ParsedRow =
  | { readonly kind: 'empty' }
  | { readonly kind: 'partial' }
  | { readonly kind: 'invalid' }
  | { readonly kind: 'complete'; readonly set: SetScoreResponse };

const POINTS_PATTERN = /^\d{1,3}$/;
const INVALID_POINTS_MESSAGE = 'Les points sont des nombres entiers positifs.';
const UNKNOWN_SERVER_VIOLATION_MESSAGE = 'Le serveur refuse ce score. Vérifiez les manches.';

const EMPTY_ROW: SetRowInput = { player1Points: '', player2Points: '' };

/** Crée les lignes du formulaire : les manches données, ou `minimumRowCount` lignes vides. */
export function createSetRows(
  sets: readonly SetScoreResponse[],
  minimumRowCount: number,
): SetRowInput[] {
  if (sets.length > 0) {
    return sets.map((set) => ({
      player1Points: String(set.player1Points),
      player2Points: String(set.player2Points),
    }));
  }
  return Array.from({ length: minimumRowCount }, () => EMPTY_ROW);
}

/** Nombre maximal de manches d'un match : `2 × setsToWin − 1`. */
export function countMaximumSets(setsToWin: number): number {
  return 2 * setsToWin - 1;
}

/** Évalue les lignes saisies : messages par manche, règle du match, score prêt à envoyer et vainqueur. */
export function evaluateSetRows(
  rows: readonly SetRowInput[],
  rules: MatchScoreRules,
): SetFormState {
  const parsedRows = trimTrailingEmptyRows(rows.map(parseRow));
  const incompleteRowNumbers = findRowNumbers(parsedRows, ['empty', 'partial']);
  const hasInvalidRow = parsedRows.some((row) => row.kind === 'invalid');
  const completeSets = parsedRows.flatMap((row) => (row.kind === 'complete' ? [row.set] : []));
  const violations =
    hasInvalidRow || completeSets.length === 0 ? [] : findMatchScoreViolations(completeSets, rules);
  const isReadyForRules = incompleteRowNumbers.length === 0 && !hasInvalidRow;
  const rowMessages = parsedRows.map((row, index) =>
    describeRowMessage(row, index + 1, violations, rules),
  );
  const isComplete = isReadyForRules && parsedRows.length > 0 && violations.length === 0;
  const sets = isComplete ? completeSets : null;
  return {
    rowMessages,
    incompleteRowNumbers,
    formMessage: isReadyForRules ? describeFormMessage(violations, parsedRows.length, rules) : null,
    sets,
    winnerSide: sets === null ? null : determineWinnerSide(sets),
    setsWonLabel: sets === null ? null : formatSetsScore(sets),
  };
}

/** Décrit une règle sportive violée, en français. */
export function describeScoreViolation(
  violation: MatchScoreViolation,
  rules: MatchScoreRules,
): string {
  switch (violation.code) {
    case 'NO_SETS':
      return 'Saisissez au moins une manche.';
    case 'INVALID_SET':
      return describeSetViolation(violation.setViolation, rules.pointsPerSet);
    case 'SETS_AFTER_MATCH_END':
      return 'Le match est déjà terminé : retirez cette manche.';
    case 'MATCH_NOT_FINISHED':
      return `Le match n'est pas terminé : un joueur doit gagner ${rules.setsToWin} manches.`;
  }
}

/** Traduit les violations renvoyées par le serveur en messages par manche et messages généraux. */
export function mapServerViolations(
  violationCodes: readonly string[],
  rules: MatchScoreRules,
): ServerViolationMessages {
  const rowMessages = new Map<number, string>();
  const formMessages: string[] = [];
  for (const code of violationCodes) {
    const violation = parseMatchScoreViolation(code);
    if (violation === null) {
      formMessages.push(UNKNOWN_SERVER_VIOLATION_MESSAGE);
    } else if (violation.code === 'INVALID_SET' || violation.code === 'SETS_AFTER_MATCH_END') {
      rowMessages.set(violation.setNumber - 1, describeScoreViolation(violation, rules));
    } else {
      formMessages.push(describeScoreViolation(violation, rules));
    }
  }
  return { rowMessages, formMessages: [...new Set(formMessages)] };
}

function describeSetViolation(violation: SetScoreViolation, pointsPerSet: number): string {
  switch (violation) {
    case 'POINTS_MUST_BE_NON_NEGATIVE_INTEGERS':
      return INVALID_POINTS_MESSAGE;
    case 'WINNER_BELOW_POINTS_PER_SET':
      return `Le vainqueur de la manche doit atteindre ${pointsPerSet} points.`;
    case 'TWO_POINT_LEAD_REQUIRED':
      return "Il faut 2 points d'écart pour gagner la manche.";
  }
}

function parseRow(row: SetRowInput): ParsedRow {
  const first = row.player1Points.trim();
  const second = row.player2Points.trim();
  if (first === '' && second === '') {
    return { kind: 'empty' };
  }
  if (first === '' || second === '') {
    return { kind: 'partial' };
  }
  if (!POINTS_PATTERN.test(first) || !POINTS_PATTERN.test(second)) {
    return { kind: 'invalid' };
  }
  return { kind: 'complete', set: { player1Points: Number(first), player2Points: Number(second) } };
}

function trimTrailingEmptyRows(rows: readonly ParsedRow[]): ParsedRow[] {
  const lastFilledIndex = rows.findLastIndex((row) => row.kind !== 'empty');
  return rows.slice(0, lastFilledIndex + 1);
}

function findRowNumbers(rows: readonly ParsedRow[], kinds: readonly ParsedRow['kind'][]): number[] {
  return rows.flatMap((row, index) => (kinds.includes(row.kind) ? [index + 1] : []));
}

function describeRowMessage(
  row: ParsedRow,
  setNumber: number,
  violations: readonly MatchScoreViolation[],
  rules: MatchScoreRules,
): string | null {
  if (row.kind === 'invalid') {
    return INVALID_POINTS_MESSAGE;
  }
  const violation = violations.find(
    (candidate) =>
      (candidate.code === 'INVALID_SET' || candidate.code === 'SETS_AFTER_MATCH_END') &&
      candidate.setNumber === setNumber,
  );
  return violation === undefined ? null : describeScoreViolation(violation, rules);
}

function describeFormMessage(
  violations: readonly MatchScoreViolation[],
  rowCount: number,
  rules: MatchScoreRules,
): string | null {
  const violation = violations.find(
    (candidate) => candidate.code === 'NO_SETS' || candidate.code === 'MATCH_NOT_FINISHED',
  );
  if (violation !== undefined) {
    return describeScoreViolation(violation, rules);
  }
  return rowCount === 0 ? describeScoreViolation({ code: 'NO_SETS' }, rules) : null;
}
