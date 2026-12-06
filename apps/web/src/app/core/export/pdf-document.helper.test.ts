import { describe, expect, it } from 'vitest';
import {
  type PdfLine,
  buildPdfDocument,
  encodePdfString,
  toWinAnsiCode,
} from './pdf-document.helper';

const INFO = {
  title: 'Classement – Open',
  author: 'Open',
  creationDate: new Date(Date.UTC(2026, 10, 28, 14, 41, 5)),
};

function line(text: string, overrides: Partial<PdfLine> = {}): PdfLine {
  return { cells: [{ text, x: 56 }], fontSize: 12, isBold: false, spaceBefore: 3, ...overrides };
}

function render(lines: readonly PdfLine[]): string {
  return String.fromCharCode(...buildPdfDocument(lines, INFO));
}

describe('buildPdfDocument', () => {
  it('starts with the PDF 1.4 header and ends with the end of file marker', () => {
    const pdf = render([line('Bonjour')]);

    expect(pdf.startsWith('%PDF-1.4\n')).toBe(true);
    expect(pdf.endsWith('%%EOF\n')).toBe(true);
  });

  it('points every xref entry at its object and startxref at the table', () => {
    const pdf = render([line('Bonjour'), line('Léa')]);

    const startXref = Number(/startxref\n(\d+)\n%%EOF/.exec(pdf)?.[1]);
    expect(pdf.slice(startXref, startXref + 4)).toBe('xref');
    const table = pdf.slice(startXref).split('\n');
    const objectCount = Number(/^0 (\d+)$/.exec(table[1] ?? '')?.[1]) - 1;
    expect(objectCount).toBe(7);
    for (let objectNumber = 1; objectNumber <= objectCount; objectNumber += 1) {
      const entry = table[2 + objectNumber] ?? '';
      expect(entry).toMatch(/^\d{10} 00000 n $/);
      const offset = Number(entry.slice(0, 10));
      expect(pdf.slice(offset, offset + `${objectNumber} 0 obj`.length)).toBe(
        `${objectNumber} 0 obj`,
      );
    }
    expect(table[2]).toBe('0000000000 65535 f ');
  });

  it('declares the document information and the base fonts with WinAnsi encoding', () => {
    const pdf = render([line('Bonjour')]);

    expect(pdf).toContain('/BaseFont /Helvetica /Encoding /WinAnsiEncoding');
    expect(pdf).toContain('/BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding');
    expect(pdf).toContain('/CreationDate (D:20261128144105Z)');
    expect(pdf).toContain('/Title (Classement \\226 Open)');
    expect(pdf).toContain('/MediaBox [0 0 595 842]');
  });

  it('encodes accented text as WinAnsi octal escapes and keeps the file ASCII', () => {
    const pdf = render([line('Élodie Müller – œuf')]);

    expect(pdf).toContain('(\\311lodie M\\374ller \\226 \\234uf) Tj');
    expect([...pdf.slice(pdf.indexOf('\n') + 6)].every((char) => char.charCodeAt(0) < 0x80)).toBe(
      true,
    );
  });

  it('declares exact stream lengths', () => {
    const pdf = render([line('Bonjour')]);

    const matched = /<< \/Length (\d+) >>\nstream\n([\s\S]*?)\nendstream/.exec(pdf);
    expect(Number(matched?.[1])).toBe(matched?.[2]?.length);
  });

  it('paginates long lists and numbers the pages', () => {
    const lines = Array.from({ length: 100 }, (_unused, index) => line(`Joueur ${index}`));

    const pdf = render(lines);

    expect(pdf).toContain('/Count 3');
    expect(pdf).toContain('(Page 1 / 3)');
    expect(pdf).toContain('(Page 3 / 3)');
  });

  it('starts a new page on request and keeps a heading with the line that follows it', () => {
    const filler = Array.from({ length: 37 }, (_unused, index) => line(`Ligne ${index}`));

    expect(render([line('A'), line('B', { isPageBreakBefore: true })])).toContain('/Count 2');
    const kept = render([
      ...filler,
      line('Titre', { isBold: true, isKeptWithNext: true }),
      line('Suite'),
    ]);
    expect(kept.indexOf('(Titre)')).toBeGreaterThan(kept.indexOf('(Page 1 / 2)'));
  });
});

describe('PDF text encoding', () => {
  it('escapes the characters that end a literal string', () => {
    expect(encodePdfString('a(b)c\\d')).toBe('(a\\(b\\)c\\\\d)');
  });

  it('replaces characters outside WinAnsi and control characters', () => {
    expect(encodePdfString('日本\n')).toBe('(?? )');
    expect(toWinAnsiCode('€')).toBe(0x80);
    expect(toWinAnsiCode('é')).toBe(0xe9);
  });
});
