import { describe, expect, it } from 'vitest';
import { parsePlayerCsv, splitCsvLine } from './player-csv';

describe('parsePlayerCsv', () => {
  it('reads players with their level and brackets, skipping the header', () => {
    const result = parsePlayerCsv(
      'Nom;Prenom;Niveau;Tableaux\nMartin;Lucas;1790;Seniors M, Open\nDupont;Léa;650;Dames\n',
    );

    expect(result.errors).toEqual([]);
    expect(result.rows).toEqual([
      {
        lineNumber: 2,
        lastName: 'Martin',
        firstName: 'Lucas',
        rating: 1790,
        bracketNames: ['Seniors M', 'Open'],
      },
      { lineNumber: 3, lastName: 'Dupont', firstName: 'Léa', rating: 650, bracketNames: ['Dames'] },
    ]);
  });

  it('accepts a file without header, with Windows line endings and a byte order mark', () => {
    const result = parsePlayerCsv('\uFEFFMartin;Lucas;100;A\r\n\r\nDupont;Léa;;\r\n');

    expect(result.errors).toEqual([]);
    expect(result.rows.map((row) => [row.lineNumber, row.lastName, row.rating])).toEqual([
      [1, 'Martin', 100],
      [3, 'Dupont', 0],
    ]);
  });

  it('allows the level and brackets columns to be omitted', () => {
    const result = parsePlayerCsv('Martin;Lucas');

    expect(result.rows).toEqual([
      { lineNumber: 1, lastName: 'Martin', firstName: 'Lucas', rating: 0, bracketNames: [] },
    ]);
  });

  it('keeps a header word as a name when it is not on the first line', () => {
    const result = parsePlayerCsv('Martin;Lucas\nNom;Hugo');

    expect(result.rows.map((row) => row.lastName)).toEqual(['Martin', 'Nom']);
  });

  it('reports each invalid line with the file line number', () => {
    const result = parsePlayerCsv(
      [
        'Martin',
        'Martin;Lucas;1;A;extra',
        ';Lucas;1',
        'Martin; ;1',
        'Martin;Lucas;beaucoup',
        'Ok;Ok;5',
      ].join('\n'),
    );

    expect(result.errors).toEqual([
      { lineNumber: 1, code: 'COLUMN_COUNT_INVALID' },
      { lineNumber: 2, code: 'COLUMN_COUNT_INVALID' },
      { lineNumber: 3, code: 'LAST_NAME_REQUIRED' },
      { lineNumber: 4, code: 'FIRST_NAME_REQUIRED' },
      { lineNumber: 5, code: 'RATING_INVALID' },
    ]);
    expect(result.rows.map((row) => row.lineNumber)).toEqual([6]);
  });

  it('rejects a negative or decimal level', () => {
    const result = parsePlayerCsv('A;B;-3\nC;D;1.5');

    expect(result.errors.map((error) => error.code)).toEqual(['RATING_INVALID', 'RATING_INVALID']);
  });
});

describe('splitCsvLine', () => {
  it('splits on semicolons', () => {
    expect(splitCsvLine('a;b;;d')).toEqual(['a', 'b', '', 'd']);
  });

  it('keeps semicolons and doubled quotes inside quoted fields', () => {
    expect(splitCsvLine('"Martin; Jr";"dit ""Lulu""";5')).toEqual([
      'Martin; Jr',
      'dit "Lulu"',
      '5',
    ]);
  });
});
