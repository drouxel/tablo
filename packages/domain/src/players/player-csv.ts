import { DEFAULT_PLAYER_RATING, normalizePersonName } from './player-rules';

export interface CsvPlayerRow {
  readonly lineNumber: number;
  readonly lastName: string;
  readonly firstName: string;
  readonly rating: number;
  readonly bracketNames: readonly string[];
}

export type CsvSyntaxErrorCode =
  'COLUMN_COUNT_INVALID' | 'LAST_NAME_REQUIRED' | 'FIRST_NAME_REQUIRED' | 'RATING_INVALID';

export interface CsvSyntaxError {
  readonly lineNumber: number;
  readonly code: CsvSyntaxErrorCode;
}

export interface CsvParseResult {
  readonly rows: readonly CsvPlayerRow[];
  readonly errors: readonly CsvSyntaxError[];
}

const COLUMN_SEPARATOR = ';';
const BRACKET_SEPARATOR = ',';
const MIN_COLUMN_COUNT = 2;
const MAX_COLUMN_COUNT = 4;
const BYTE_ORDER_MARK = '\uFEFF';

/**
 * Lit un fichier `Nom;Prenom;Niveau;Tableaux` (en-tête facultatif, `Niveau` et `Tableaux` facultatifs,
 * `Tableaux` séparés par des virgules). Les lignes vides sont ignorées ; les numéros de ligne sont ceux du fichier.
 */
export function parsePlayerCsv(text: string): CsvParseResult {
  const lines = text.replace(BYTE_ORDER_MARK, '').split(/\r?\n/);
  const rows: CsvPlayerRow[] = [];
  const errors: CsvSyntaxError[] = [];
  let hasSeenContent = false;

  lines.forEach((line, index) => {
    if (line.trim().length === 0) {
      return;
    }
    const cells = splitCsvLine(line);
    const isHeader = !hasSeenContent && isHeaderRow(cells);
    hasSeenContent = true;
    if (isHeader) {
      return;
    }
    const parsed = parseRow(cells, index + 1);
    if ('code' in parsed) {
      errors.push(parsed);
    } else {
      rows.push(parsed);
    }
  });
  return { rows, errors };
}

function isHeaderRow(cells: readonly string[]): boolean {
  const firstCell = (cells[0] ?? '').trim().toLowerCase();
  return firstCell === 'nom';
}

function parseRow(cells: readonly string[], lineNumber: number): CsvPlayerRow | CsvSyntaxError {
  if (cells.length < MIN_COLUMN_COUNT || cells.length > MAX_COLUMN_COUNT) {
    return { lineNumber, code: 'COLUMN_COUNT_INVALID' };
  }
  const lastName = normalizePersonName(cells[0] ?? '');
  const firstName = normalizePersonName(cells[1] ?? '');
  const rating = parseRating(cells[2] ?? '');
  if (lastName.length === 0) {
    return { lineNumber, code: 'LAST_NAME_REQUIRED' };
  }
  if (firstName.length === 0) {
    return { lineNumber, code: 'FIRST_NAME_REQUIRED' };
  }
  if (rating === null) {
    return { lineNumber, code: 'RATING_INVALID' };
  }
  return {
    lineNumber,
    lastName,
    firstName,
    rating,
    bracketNames: parseBracketNames(cells[3] ?? ''),
  };
}

function parseRating(cell: string): number | null {
  const trimmedCell = cell.trim();
  if (trimmedCell.length === 0) {
    return DEFAULT_PLAYER_RATING;
  }
  return /^\d+$/.test(trimmedCell) ? Number(trimmedCell) : null;
}

function parseBracketNames(cell: string): string[] {
  return cell
    .split(BRACKET_SEPARATOR)
    .map((name) => normalizePersonName(name))
    .filter((name) => name.length > 0);
}

/** Découpe une ligne sur `;` en respectant les champs entre guillemets (`""` pour un guillemet littéral). */
export function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let isInsideQuotes = false;
  for (let index = 0; index < line.length; index += 1) {
    const character = line.charAt(index);
    if (isInsideQuotes && character === '"' && line.charAt(index + 1) === '"') {
      current += '"';
      index += 1;
    } else if (character === '"') {
      isInsideQuotes = !isInsideQuotes;
    } else if (character === COLUMN_SEPARATOR && !isInsideQuotes) {
      cells.push(current);
      current = '';
    } else {
      current += character;
    }
  }
  cells.push(current);
  return cells;
}
