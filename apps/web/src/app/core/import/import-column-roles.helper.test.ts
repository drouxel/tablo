import type { DelimitedTable } from '@tablo/domain';
import { describe, expect, it } from 'vitest';
import {
  describeColumns,
  describeDelimiter,
  validateColumnRoles,
} from './import-column-roles.helper';

const TABLE: DelimitedTable = {
  delimiter: ';',
  records: [
    { lineNumber: 1, cells: ['Nom', '', 'Tableau'] },
    { lineNumber: 2, cells: ['Martin', 'x', 'A'] },
    { lineNumber: 3, cells: ['Roux', '', 'A'] },
    { lineNumber: 4, cells: ['Colin', ' ', 'B', 'extra'] },
    { lineNumber: 5, cells: ['Petit', '', 'C'] },
    { lineNumber: 6, cells: ['Blanc', '', 'D'] },
  ],
};

describe('describeColumns', () => {
  it('uses titles, falls back to numbered titles and keeps three distinct samples', () => {
    const columns = describeColumns(TABLE, true);

    expect(columns.map((column) => column.title)).toEqual([
      'Nom',
      'Colonne 2',
      'Tableau',
      'Colonne 4',
    ]);
    expect(columns[0]?.samples).toEqual(['Martin', 'Roux', 'Colin']);
    expect(columns[1]?.samples).toEqual(['x']);
    expect(columns[2]?.samples).toEqual(['A', 'B', 'C']);
  });

  it('includes the first record as data without a header row', () => {
    expect(describeColumns(TABLE, false)[0]).toMatchObject({
      title: 'Colonne 1',
      samples: ['Nom', 'Martin', 'Roux'],
    });
  });
});

describe('describeDelimiter', () => {
  it('names the three delimiters', () => {
    expect([',', ';', '\t'].map((delimiter) => describeDelimiter(delimiter as ','))).toEqual([
      'virgule',
      'point-virgule',
      'tabulation',
    ]);
  });
});

describe('validateColumnRoles', () => {
  it('accepts separate names or a full name', () => {
    expect(validateColumnRoles(['LAST_NAME', 'FIRST_NAME', 'IGNORED'])).toBeNull();
    expect(validateColumnRoles(['FULL_NAME', 'RATING', 'BRACKETS'])).toBeNull();
  });

  it('requires a last name and a first name', () => {
    expect(validateColumnRoles(['LAST_NAME', 'IGNORED'])).toContain('Indiquez la colonne du nom');
    expect(validateColumnRoles(['IGNORED'])).toContain('Indiquez la colonne du nom');
  });

  it('refuses a role used twice, except Ignorer', () => {
    expect(validateColumnRoles(['LAST_NAME', 'FIRST_NAME', 'RATING', 'RATING'])).toBe(
      'Une seule colonne peut être « Niveau » : choisissez « Ignorer » pour les autres.',
    );
    expect(validateColumnRoles(['LAST_NAME', 'FIRST_NAME', 'IGNORED', 'IGNORED'])).toBeNull();
  });

  it('refuses mixing a full name with separate names', () => {
    expect(validateColumnRoles(['FULL_NAME', 'FIRST_NAME'])).toContain('soit une colonne');
  });
});
