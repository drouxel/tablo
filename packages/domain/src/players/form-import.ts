import type {
  DelimitedRecord,
  DelimitedTable,
  FormImportLine,
  FormImportResult,
  FormImportSettings,
  ImportColumnRole,
  PlayerImportSyntaxErrorCode,
} from './form-import-types';
import { splitBracketCell } from './bracket-values';
import { normalizeImportKey } from './import-key';
import { parseImportRating } from './import-rating';
import { buildPlayerKey, normalizePersonName } from './player-rules';

interface LineDraft {
  readonly lineNumber: number;
  readonly lastName: string;
  readonly firstName: string;
  readonly rating: number | null;
  readonly bracketNames: readonly string[];
}

interface KeptLine {
  readonly lineNumber: number;
  readonly bracketSignature: string;
}

/** Transforme un tableau délimité en lignes d'import selon les réglages du juge-arbitre ; les colonnes ignorées ne sont jamais lues. */
export function buildFormImport(
  table: DelimitedTable,
  settings: FormImportSettings,
): FormImportResult {
  const keptLinesByPlayerKey = new Map<string, KeptLine>();
  const dataRecords = table.records.slice(settings.hasHeaderRow ? 1 : 0);
  const lines = dataRecords.map((record) => {
    const draft = readDraft(record, settings);
    const line = classifyDraft(draft, settings, keptLinesByPlayerKey);
    if (line.status === 'IMPORTED') {
      keptLinesByPlayerKey.set(buildPlayerKey(line.firstName, line.lastName), {
        lineNumber: line.lineNumber,
        bracketSignature: buildBracketSignature(line.bracketNames),
      });
    }
    return line;
  });
  const rows = lines
    .filter((line) => line.status === 'IMPORTED')
    .map(({ lineNumber, lastName, firstName, rating, bracketNames }) => ({
      lineNumber,
      lastName,
      firstName,
      rating,
      bracketNames,
    }));
  return { lines, rows };
}

function readCell(
  record: DelimitedRecord,
  settings: FormImportSettings,
  role: ImportColumnRole,
): string {
  const columnIndex = settings.columnRoles.indexOf(role);
  return columnIndex < 0 ? '' : normalizePersonName(record.cells[columnIndex] ?? '');
}

function readDraft(record: DelimitedRecord, settings: FormImportSettings): LineDraft {
  const { lastName, firstName } = readNames(record, settings);
  const ratingCell = readCell(record, settings, 'RATING');
  return {
    lineNumber: record.lineNumber,
    lastName,
    firstName,
    rating: parseImportRating(ratingCell),
    bracketNames: readBracketNames(record, settings),
  };
}

function readNames(
  record: DelimitedRecord,
  settings: FormImportSettings,
): { lastName: string; firstName: string } {
  if (!settings.columnRoles.includes('FULL_NAME')) {
    return {
      lastName: readCell(record, settings, 'LAST_NAME'),
      firstName: readCell(record, settings, 'FIRST_NAME'),
    };
  }
  const fullName = readCell(record, settings, 'FULL_NAME');
  const separatorIndex = fullName.indexOf(' ');
  const head = separatorIndex < 0 ? fullName : fullName.slice(0, separatorIndex);
  const tail = separatorIndex < 0 ? '' : fullName.slice(separatorIndex + 1);
  return settings.fullNameOrder === 'FIRST_THEN_LAST'
    ? { lastName: tail, firstName: head }
    : { lastName: head, firstName: tail };
}

function readBracketNames(record: DelimitedRecord, settings: FormImportSettings): string[] {
  const names = splitBracketCell(readCell(record, settings, 'BRACKETS'))
    .map((value) => settings.bracketChoices.get(normalizeImportKey(value)) ?? null)
    .filter((name): name is string => name !== null);
  return [...new Set(names)];
}

function buildBracketSignature(bracketNames: readonly string[]): string {
  return [...bracketNames].sort((first, second) => first.localeCompare(second)).join('|');
}

function classifyDraft(
  draft: LineDraft,
  settings: FormImportSettings,
  keptLinesByPlayerKey: ReadonlyMap<string, KeptLine>,
): FormImportLine {
  const line = {
    lineNumber: draft.lineNumber,
    lastName: draft.lastName,
    firstName: draft.firstName,
    rating: draft.rating ?? 0,
    bracketNames: draft.bracketNames,
    errorCode: null,
    keptLineNumber: null,
    hasDifferentBrackets: false,
  };
  return { ...line, ...classifyStatus(draft, settings, keptLinesByPlayerKey) };
}

function classifyStatus(
  draft: LineDraft,
  settings: FormImportSettings,
  keptLinesByPlayerKey: ReadonlyMap<string, KeptLine>,
): Pick<FormImportLine, 'status'> & Partial<FormImportLine> {
  if (draft.lastName.length === 0 && draft.firstName.length === 0) {
    return { status: 'BLANK' };
  }
  if (settings.excludedLineNumbers.has(draft.lineNumber)) {
    return { status: 'EXCLUDED' };
  }
  const errorCode = findErrorCode(draft);
  if (errorCode !== null) {
    return { status: 'ERROR', errorCode };
  }
  const keptLine = keptLinesByPlayerKey.get(buildPlayerKey(draft.firstName, draft.lastName));
  if (keptLine === undefined) {
    return { status: 'IMPORTED' };
  }
  return {
    status: 'DUPLICATE_IGNORED',
    keptLineNumber: keptLine.lineNumber,
    hasDifferentBrackets: keptLine.bracketSignature !== buildBracketSignature(draft.bracketNames),
  };
}

function findErrorCode(draft: LineDraft): PlayerImportSyntaxErrorCode | null {
  if (draft.lastName.length === 0) {
    return 'LAST_NAME_REQUIRED';
  }
  if (draft.firstName.length === 0) {
    return 'FIRST_NAME_REQUIRED';
  }
  return draft.rating === null ? 'RATING_INVALID' : null;
}
