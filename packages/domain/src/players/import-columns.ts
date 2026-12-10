import type { DelimitedTable, ImportColumnRole } from './form-import-types';
import { normalizeImportKey } from './import-key';
import { isNumericCell } from './import-rating';

type HeaderRole = Exclude<ImportColumnRole, 'IGNORED'>;

const HEADER_SYNONYMS: ReadonlyArray<readonly [HeaderRole, ReadonlySet<string>]> = [
  [
    'LAST_NAME',
    new Set([
      'nom',
      'nom de famille',
      'nom famille',
      'last name',
      'lastname',
      'surname',
      'family name',
    ]),
  ],
  ['FIRST_NAME', new Set(['prenom', 'prenoms', 'first name', 'firstname', 'given name'])],
  [
    'FULL_NAME',
    new Set([
      'nom complet',
      'nom et prenom',
      'nom prenom',
      'prenom nom',
      'joueur',
      'participant',
      'full name',
      'name',
    ]),
  ],
  ['RATING', new Set(['niveau', 'classement', 'points', 'rating', 'elo', 'points licence'])],
  [
    'BRACKETS',
    new Set([
      'tableau',
      'tableaux',
      'categorie',
      'epreuve',
      'tournoi',
      'serie',
      'inscription',
      'inscriptions',
    ]),
  ],
];
const BRACKET_KEYWORDS: ReadonlySet<string> = new Set(['tableau', 'categorie', 'epreuve']);
const RATING_COLUMN_INDEX = 2;

function findHeaderRole(headerCell: string): HeaderRole | null {
  const key = normalizeImportKey(headerCell);
  const synonymEntry = HEADER_SYNONYMS.find(([, synonyms]) => synonyms.has(key));
  if (synonymEntry !== undefined) {
    return synonymEntry[0];
  }
  return key.split(' ').some((word) => BRACKET_KEYWORDS.has(word)) ? 'BRACKETS' : null;
}

/** Vrai si la première ligne est un en-tête : intitulé connu, ou aucun nombre alors que la ligne suivante en contient. */
export function detectHeaderRow(table: DelimitedTable): boolean {
  const firstCells = table.records[0]?.cells ?? [];
  if (firstCells.some((cell) => findHeaderRole(cell) !== null)) {
    return true;
  }
  const secondCells = table.records[1]?.cells ?? [];
  return !firstCells.some(isNumericCell) && secondCells.some(isNumericCell);
}

/** Signature stable des intitulés d'un formulaire, pour mémoriser la configuration choisie. */
export function buildHeaderSignature(headerCells: readonly string[]): string {
  return headerCells
    .map(normalizeImportKey)
    .filter((key) => key.length > 0)
    .join('|');
}

/** Propose un rôle par colonne, d'après les intitulés ou, sans en-tête, la disposition `Nom;Prenom;Niveau;Tableaux`. */
export function suggestColumnRoles(
  table: DelimitedTable,
  hasHeaderRow: boolean,
): ImportColumnRole[] {
  const columnCount = Math.max(0, ...table.records.map((record) => record.cells.length));
  return hasHeaderRow
    ? suggestRolesFromHeader(table.records[0]?.cells ?? [], columnCount)
    : suggestRolesFromPosition(table, columnCount);
}

function suggestRolesFromHeader(
  headerCells: readonly string[],
  columnCount: number,
): ImportColumnRole[] {
  const candidates = Array.from({ length: columnCount }, (_, index) =>
    findHeaderRole(headerCells[index] ?? ''),
  );
  const hasSplitNames = candidates.some((role) => role === 'LAST_NAME' || role === 'FIRST_NAME');
  const claimedRoles = new Set<HeaderRole>();
  return candidates.map((candidate) => {
    const isUnavailable =
      candidate === null ||
      claimedRoles.has(candidate) ||
      (candidate === 'FULL_NAME' && hasSplitNames);
    if (isUnavailable) {
      return 'IGNORED';
    }
    claimedRoles.add(candidate);
    return candidate;
  });
}

function suggestRolesFromPosition(table: DelimitedTable, columnCount: number): ImportColumnRole[] {
  const hasRatingColumn = table.records.every((record) => {
    const cell = record.cells[RATING_COLUMN_INDEX] ?? '';
    return cell.trim().length === 0 || isNumericCell(cell);
  });
  const positionalRoles: ImportColumnRole[] = hasRatingColumn
    ? ['LAST_NAME', 'FIRST_NAME', 'RATING', 'BRACKETS']
    : ['LAST_NAME', 'FIRST_NAME', 'BRACKETS'];
  return Array.from({ length: columnCount }, (_, index) => positionalRoles[index] ?? 'IGNORED');
}
