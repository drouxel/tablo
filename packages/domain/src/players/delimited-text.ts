import type { DelimitedRecord, DelimitedTable, DelimiterCharacter } from './form-import-types';

const BYTE_ORDER_MARK = '\uFEFF';
const DELIMITER_CANDIDATES: readonly DelimiterCharacter[] = [';', ',', '\t'];
const DETECTION_RECORD_COUNT = 10;
const MINIMUM_CELL_COUNT = 2;

interface ParserState {
  readonly records: DelimitedRecord[];
  cells: string[];
  cell: string;
  isInsideQuotes: boolean;
  hasContent: boolean;
  line: number;
  startLine: number;
}

/**
 * Lit un texte délimité (RFC 4180 : guillemets doubles, `""` échappé, retours à la ligne dans une cellule
 * entre guillemets). Le délimiteur est détecté ; les cellules ne sont pas nettoyées.
 */
export function parseDelimitedText(text: string): DelimitedTable {
  const normalizedText = normalizeText(text);
  const delimiter = detectDelimiter(normalizedText);
  return { delimiter, records: parseRecords(normalizedText, delimiter, Infinity) };
}

function normalizeText(text: string): string {
  const withoutMark = text.startsWith(BYTE_ORDER_MARK) ? text.slice(1) : text;
  return withoutMark.replace(/\r\n?/g, '\n');
}

function detectDelimiter(text: string): DelimiterCharacter {
  let bestDelimiter: DelimiterCharacter = ';';
  let bestCellCount = 0;
  for (const candidate of DELIMITER_CANDIDATES) {
    const cellCount = findConstantCellCount(parseRecords(text, candidate, DETECTION_RECORD_COUNT));
    if (cellCount > bestCellCount) {
      bestDelimiter = candidate;
      bestCellCount = cellCount;
    }
  }
  return bestDelimiter;
}

function findConstantCellCount(records: readonly DelimitedRecord[]): number {
  const firstCount = records[0]?.cells.length ?? 0;
  const isConstant = records.every((record) => record.cells.length === firstCount);
  return isConstant && firstCount >= MINIMUM_CELL_COUNT ? firstCount : 0;
}

function parseRecords(
  text: string,
  delimiter: DelimiterCharacter,
  recordLimit: number,
): DelimitedRecord[] {
  const state: ParserState = {
    records: [],
    cells: [],
    cell: '',
    isInsideQuotes: false,
    hasContent: false,
    line: 1,
    startLine: 1,
  };
  let index = 0;
  while (index < text.length && state.records.length < recordLimit) {
    index += consumeCharacter(state, text, index, delimiter);
  }
  if (state.records.length < recordLimit) {
    endRecord(state);
  }
  return state.records;
}

function consumeCharacter(
  state: ParserState,
  text: string,
  index: number,
  delimiter: DelimiterCharacter,
): number {
  const character = text.charAt(index);
  if (state.isInsideQuotes) {
    return consumeQuotedCharacter(state, text, index, character);
  }
  if (character === '"' && state.cell.length === 0) {
    state.isInsideQuotes = true;
    state.hasContent = true;
  } else if (character === delimiter) {
    state.cells.push(state.cell);
    state.cell = '';
    state.hasContent = true;
  } else if (character === '\n') {
    endRecord(state);
    state.line += 1;
    state.startLine = state.line;
  } else {
    state.cell += character;
    state.hasContent = true;
  }
  return 1;
}

function consumeQuotedCharacter(
  state: ParserState,
  text: string,
  index: number,
  character: string,
): number {
  if (character !== '"') {
    state.cell += character;
    state.line += character === '\n' ? 1 : 0;
    return 1;
  }
  if (text.charAt(index + 1) === '"') {
    state.cell += '"';
    return 2;
  }
  state.isInsideQuotes = false;
  return 1;
}

function endRecord(state: ParserState): void {
  if (state.hasContent) {
    state.records.push({ lineNumber: state.startLine, cells: [...state.cells, state.cell] });
  }
  state.cells = [];
  state.cell = '';
  state.hasContent = false;
  state.isInsideQuotes = false;
}
