import { describe, expect, it } from 'vitest';
import { decodeCsvBytes, readCsvPreview, summarizeCsvText } from './player-csv-file.helper';

const WINDOWS_1252_BYTES = new Uint8Array([
  0x4d, 0x75, 0x6c, 0x6c, 0x65, 0x72, 0x3b, 0x4a, 0xe9, 0x72, 0xf4, 0x6d, 0x65,
]);

describe('decodeCsvBytes', () => {
  it('reads valid UTF-8', () => {
    const bytes = new TextEncoder().encode('Müller;Jérôme');

    expect(decodeCsvBytes(bytes.buffer)).toBe('Müller;Jérôme');
  });

  it('falls back to windows-1252 for French spreadsheet exports', () => {
    expect(decodeCsvBytes(WINDOWS_1252_BYTES.buffer)).toBe('Muller;Jérôme');
  });
});

describe('summarizeCsvText', () => {
  it('counts the non-empty lines', () => {
    expect(summarizeCsvText('Martin;Lucas\r\n\r\nRoux;Nathan;12\n  \n')).toEqual({
      lineCount: 2,
      hasHeader: false,
    });
  });

  it('does not count the header, even after a byte order mark', () => {
    expect(summarizeCsvText('\uFEFFNom;Prenom;Niveau;Tableaux\nMartin;Lucas')).toEqual({
      lineCount: 1,
      hasHeader: true,
    });
  });

  it('counts nothing in an empty file', () => {
    expect(summarizeCsvText('')).toEqual({ lineCount: 0, hasHeader: false });
  });
});

describe('readCsvPreview', () => {
  it('reads the chosen file and summarises it', async () => {
    const file = new File(['Nom;Prenom\nMartin;Lucas'], 'joueurs.csv', { type: 'text/csv' });

    const preview = await readCsvPreview(file);

    expect(preview).toEqual({
      fileName: 'joueurs.csv',
      text: 'Nom;Prenom\nMartin;Lucas',
      lineCount: 1,
      hasHeader: true,
    });
  });
});
