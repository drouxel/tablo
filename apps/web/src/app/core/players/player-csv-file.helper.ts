const UTF8_ENCODING = 'utf-8';
const FRENCH_EXCEL_ENCODING = 'windows-1252';
const BYTE_ORDER_MARK = '\uFEFF';
const HEADER_FIRST_CELL = 'nom';

export interface CsvPreview {
  readonly fileName: string;
  readonly text: string;
  readonly lineCount: number;
  readonly hasHeader: boolean;
}

/** Décode un fichier CSV en UTF-8 ; si les octets ne sont pas de l'UTF-8 valide, utilise windows-1252. */
export function decodeCsvBytes(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder(UTF8_ENCODING, { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder(FRENCH_EXCEL_ENCODING).decode(bytes);
  }
}

/** Compte les lignes non vides d'un CSV et détecte son en-tête ; l'en-tête n'est pas compté. */
export function summarizeCsvText(text: string): Pick<CsvPreview, 'lineCount' | 'hasHeader'> {
  const nonEmptyLines = text
    .replace(BYTE_ORDER_MARK, '')
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0);
  const firstCell = (nonEmptyLines[0] ?? '').split(';')[0] ?? '';
  const hasHeader = firstCell.trim().toLowerCase() === HEADER_FIRST_CELL;
  return { lineCount: nonEmptyLines.length - (hasHeader ? 1 : 0), hasHeader };
}

/** Lit un fichier choisi dans le navigateur et prépare son aperçu avant envoi. */
export async function readCsvPreview(file: File): Promise<CsvPreview> {
  const text = decodeCsvBytes(await file.arrayBuffer());
  return { fileName: file.name, text, ...summarizeCsvText(text) };
}
