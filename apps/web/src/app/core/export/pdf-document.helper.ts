export interface PdfCell {
  readonly text: string;
  readonly x: number;
}

export interface PdfLine {
  readonly cells: readonly PdfCell[];
  readonly fontSize: number;
  readonly isBold: boolean;
  readonly spaceBefore: number;
  readonly hasRuleBelow?: boolean;
  readonly isKeptWithNext?: boolean;
  readonly isPageBreakBefore?: boolean;
}

export interface PdfDocumentInfo {
  readonly title: string;
  readonly author: string;
  readonly creationDate: Date;
}

const PAGE_WIDTH = 595;
const PAGE_HEIGHT = 842;
export const PDF_MARGIN = 56;
const FOOTER_FONT_SIZE = 9;
const FOOTER_BASELINE = 30;
const LINE_HEIGHT_FACTOR = 1.35;
const RULE_GAP = 4;
const FIRST_OBJECT_PAGE_NUMBER = 6;
const OBJECTS_PER_PAGE = 2;
const OCTAL_RADIX = 8;
const OCTAL_WIDTH = 3;
const FIRST_NON_ASCII = 0x80;
const REPLACEMENT_CODE = 0x3f;
const BINARY_COMMENT = '%\u00E2\u00E3\u00CF\u00D3\n';

const WIN_ANSI_SPECIALS: ReadonlyMap<string, number> = new Map([
  ['€', 0x80],
  ['‚', 0x82],
  ['ƒ', 0x83],
  ['„', 0x84],
  ['…', 0x85],
  ['†', 0x86],
  ['‡', 0x87],
  ['ˆ', 0x88],
  ['‰', 0x89],
  ['Š', 0x8a],
  ['‹', 0x8b],
  ['Œ', 0x8c],
  ['Ž', 0x8e],
  ['‘', 0x91],
  ['’', 0x92],
  ['“', 0x93],
  ['”', 0x94],
  ['•', 0x95],
  ['–', 0x96],
  ['—', 0x97],
  ['˜', 0x98],
  ['™', 0x99],
  ['š', 0x9a],
  ['›', 0x9b],
  ['œ', 0x9c],
  ['ž', 0x9e],
  ['Ÿ', 0x9f],
]);

/** Code WinAnsi d'un caractère ; `?` quand il n'existe pas dans l'encodage. */
export function toWinAnsiCode(character: string): number {
  const special = WIN_ANSI_SPECIALS.get(character);
  if (special !== undefined) {
    return special;
  }
  const code = character.codePointAt(0) ?? REPLACEMENT_CODE;
  const isLatin1 = code < FIRST_NON_ASCII || (code >= 0xa0 && code <= 0xff);
  return isLatin1 ? code : REPLACEMENT_CODE;
}

/** Chaîne littérale PDF : ASCII uniquement, les caractères WinAnsi hors ASCII sont en octal. */
export function encodePdfString(text: string): string {
  let encoded = '';
  for (const character of text) {
    const code = toWinAnsiCode(character);
    if (character === '\\' || character === '(' || character === ')') {
      encoded += `\\${character}`;
    } else if (code < 0x20) {
      encoded += ' ';
    } else if (code < FIRST_NON_ASCII) {
      encoded += String.fromCharCode(code);
    } else {
      encoded += `\\${code.toString(OCTAL_RADIX).padStart(OCTAL_WIDTH, '0')}`;
    }
  }
  return `(${encoded})`;
}

function formatPdfDate(date: Date): string {
  const pad = (value: number): string => String(value).padStart(2, '0');
  return `D:${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`;
}

function formatNumber(value: number): string {
  return String(Math.round(value * 100) / 100);
}

function lineHeight(line: PdfLine): number {
  return line.spaceBefore + line.fontSize * LINE_HEIGHT_FACTOR;
}

function shouldStartPage(
  line: PdfLine,
  next: PdfLine | undefined,
  cursor: number,
  isPageEmpty: boolean,
): boolean {
  if (isPageEmpty) {
    return false;
  }
  const needed = lineHeight(line) + (line.isKeptWithNext && next ? lineHeight(next) : 0);
  return line.isPageBreakBefore === true || cursor - needed < PDF_MARGIN;
}

function paginate(lines: readonly PdfLine[]): PdfLine[][] {
  const pages: PdfLine[][] = [[]];
  let cursor = PAGE_HEIGHT - PDF_MARGIN;
  lines.forEach((line, index) => {
    const isPageEmpty = (pages.at(-1)?.length ?? 0) === 0;
    if (shouldStartPage(line, lines[index + 1], cursor, isPageEmpty)) {
      pages.push([]);
      cursor = PAGE_HEIGHT - PDF_MARGIN;
    }
    const page = pages[pages.length - 1] ?? [];
    const placed = page.length === 0 ? { ...line, spaceBefore: 0 } : line;
    cursor -= lineHeight(placed);
    page.push(placed);
  });
  return pages;
}

function buildPageContent(lines: readonly PdfLine[], pageNumber: number, pageCount: number) {
  const commands: string[] = [];
  let cursor = PAGE_HEIGHT - PDF_MARGIN;
  for (const line of lines) {
    cursor -= lineHeight(line);
    const baseline = cursor + line.fontSize * (LINE_HEIGHT_FACTOR - 1);
    const font = line.isBold ? '/F2' : '/F1';
    for (const cell of line.cells) {
      commands.push(
        `BT ${font} ${formatNumber(line.fontSize)} Tf 1 0 0 1 ${formatNumber(cell.x)} ${formatNumber(baseline)} Tm ${encodePdfString(cell.text)} Tj ET`,
      );
    }
    if (line.hasRuleBelow) {
      const ruleY = baseline - RULE_GAP;
      commands.push(
        `q 0.6 w 0.6 G ${PDF_MARGIN} ${formatNumber(ruleY)} m ${PAGE_WIDTH - PDF_MARGIN} ${formatNumber(ruleY)} l S Q`,
      );
    }
  }
  commands.push(
    `BT /F1 ${FOOTER_FONT_SIZE} Tf 1 0 0 1 ${PDF_MARGIN} ${FOOTER_BASELINE} Tm ${encodePdfString(`Page ${pageNumber} / ${pageCount}`)} Tj ET`,
  );
  return commands.join('\n');
}

/** Assemble les objets PDF numérotés, la table xref aux offsets exacts et la fin de fichier. */
function assemble(objects: readonly string[], infoObjectNumber: number): string {
  let output = `%PDF-1.4\n${BINARY_COMMENT}`;
  const offsets: number[] = [];
  objects.forEach((body, index) => {
    offsets.push(output.length);
    output += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefOffset = output.length;
  output += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) {
    output += `${String(offset).padStart(10, '0')} 00000 n \n`;
  }
  output += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info ${infoObjectNumber} 0 R >>\n`;
  output += `startxref\n${xrefOffset}\n%%EOF\n`;
  return output;
}

function toBytes(text: string): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(text.length);
  for (let index = 0; index < text.length; index += 1) {
    bytes[index] = text.charCodeAt(index);
  }
  return bytes;
}

/** Construit un PDF 1.4 A4 portrait en Helvetica / Helvetica-Bold (WinAnsi), paginé automatiquement. */
export function buildPdfDocument(
  lines: readonly PdfLine[],
  info: PdfDocumentInfo,
): Uint8Array<ArrayBuffer> {
  const pages = paginate(lines);
  const pageObjects = pages.flatMap((pageLines, index) => {
    const pageObjectNumber = FIRST_OBJECT_PAGE_NUMBER + index * OBJECTS_PER_PAGE;
    const content = buildPageContent(pageLines, index + 1, pages.length);
    return [
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${pageObjectNumber + 1} 0 R >>`,
      `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    ];
  });
  const kids = pages
    .map((_page, index) => `${FIRST_OBJECT_PAGE_NUMBER + index * OBJECTS_PER_PAGE} 0 R`)
    .join(' ');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
    `<< /Title ${encodePdfString(info.title)} /Author ${encodePdfString(info.author)} /Producer (Tablo) /CreationDate (${formatPdfDate(info.creationDate)}) >>`,
    ...pageObjects,
  ];
  return toBytes(assemble(objects, 5));
}
