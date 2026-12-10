import { describe, expect, it } from 'vitest';
import { buildFormImport } from './form-import';
import { parseDelimitedText } from './delimited-text';
import type { FormImportSettings, ImportColumnRole } from './form-import-types';

function settingsOf(
  columnRoles: readonly ImportColumnRole[],
  overrides: Partial<FormImportSettings> = {},
): FormImportSettings {
  return {
    hasHeaderRow: false,
    columnRoles,
    fullNameOrder: 'FIRST_THEN_LAST',
    bracketChoices: new Map<string, string | null>([
      ['open', 'Open'],
      ['loisirs', 'Loisirs'],
      ['loisir', 'Loisirs'],
      ['dames', 'Dames'],
      ['autre', null],
    ]),
    excludedLineNumbers: new Set<number>(),
    ...overrides,
  };
}

const CANONICAL_ROLES: ImportColumnRole[] = ['LAST_NAME', 'FIRST_NAME', 'RATING', 'BRACKETS'];

function run(text: string, overrides: Partial<FormImportSettings> = {}) {
  return buildFormImport(parseDelimitedText(text), settingsOf(CANONICAL_ROLES, overrides));
}

describe('buildFormImport', () => {
  it('imports the canonical layout with a multi-bracket cell', () => {
    const result = run('Dupont;Jean;1200;Open,Loisirs');

    expect(result.rows).toEqual([
      {
        lineNumber: 1,
        lastName: 'Dupont',
        firstName: 'Jean',
        rating: 1200,
        bracketNames: ['Open', 'Loisirs'],
      },
    ]);
    expect(result.lines[0]?.status).toBe('IMPORTED');
  });

  it('skips the header row and keeps physical line numbers', () => {
    const result = run('Nom;Prénom;Niveau;Tableaux\nDupont;Jean;1;Open', { hasHeaderRow: true });

    expect(result.lines.map((line) => line.lineNumber)).toEqual([2]);
  });

  it('cleans names but keeps their case', () => {
    const result = run('  Le   Gal ;MARIE  claire;;');

    expect(result.rows[0]).toMatchObject({
      lastName: 'Le Gal',
      firstName: 'MARIE claire',
      rating: 0,
    });
  });

  it('reads ratings with spaces and a decimal comma, and flags invalid ones', () => {
    const result = run('A;B;1 200;\nC;D;1200,5;\nE;F;oops;');

    expect(result.rows.map((row) => row.rating)).toEqual([1200, 1200]);
    expect(result.lines[2]).toMatchObject({
      status: 'ERROR',
      errorCode: 'RATING_INVALID',
      rating: 0,
    });
  });

  it('reports a missing last name or first name', () => {
    const result = run(';Jean;1;\nDupont;;1;');

    expect(result.lines.map((line) => [line.status, line.errorCode])).toEqual([
      ['ERROR', 'LAST_NAME_REQUIRED'],
      ['ERROR', 'FIRST_NAME_REQUIRED'],
    ]);
    expect(result.rows).toEqual([]);
  });

  it('marks a line without any name as blank', () => {
    const result = run('Dupont;Jean;1;\n;;;\nMartin;Léa;2;');

    expect(result.lines.map((line) => line.status)).toEqual(['IMPORTED', 'BLANK', 'IMPORTED']);
  });

  it('excludes the lines chosen by the referee, even invalid ones', () => {
    const result = run('Dupont;Jean;1;\n;Léa;x;', { excludedLineNumbers: new Set([1, 2]) });

    expect(result.lines.map((line) => line.status)).toEqual(['EXCLUDED', 'EXCLUDED']);
    expect(result.rows).toEqual([]);
  });

  it('keeps the first line of a duplicate player and points to it', () => {
    const result = run('Dupont;Jean;1;Open\nDUPONT ; jean;1;open');

    expect(result.lines[1]).toMatchObject({
      status: 'DUPLICATE_IGNORED',
      keptLineNumber: 1,
      hasDifferentBrackets: false,
    });
    expect(result.rows).toHaveLength(1);
  });

  it('flags a duplicate that registers to different brackets', () => {
    const result = run('Dupont;Jean;1;Open\nDupont;Jean;1;Open,Dames\nDupont;Jean;1;Dames,Open');

    expect(result.lines.map((line) => line.hasDifferentBrackets)).toEqual([false, true, true]);
  });

  it('does not treat a line excluded or in error as the kept line', () => {
    const result = run('Dupont;Jean;x;\nDupont;Jean;1;', {});

    expect(result.lines.map((line) => line.status)).toEqual(['ERROR', 'IMPORTED']);
  });

  it('drops unknown values, ignored choices and repeated names from the brackets', () => {
    const result = run(
      'Dupont;Jean;1;"Open,Inconnu,Autre,open,Loisir,Loisirs"\nMartin;Léa;2;Dames',
    );

    expect(result.rows[0]?.bracketNames).toEqual(['Open', 'Loisirs']);
  });

  it('never reads ignored columns and tolerates short records', () => {
    const roles: ImportColumnRole[] = ['IGNORED', 'LAST_NAME', 'FIRST_NAME', 'IGNORED', 'BRACKETS'];
    const result = buildFormImport(
      parseDelimitedText('0612345678,Dupont,Jean,jean@example.invalid,Open\nx,Martin,,,'),
      settingsOf(roles),
    );

    expect(result.lines[0]).toMatchObject({
      lastName: 'Dupont',
      firstName: 'Jean',
      bracketNames: ['Open'],
    });
    expect(JSON.stringify(result)).not.toContain('0612345678');
    expect(JSON.stringify(result)).not.toContain('example.invalid');
    expect(result.lines[1]?.errorCode).toBe('FIRST_NAME_REQUIRED');
  });

  it('imports without any bracket or rating column', () => {
    const result = buildFormImport(
      parseDelimitedText('Dupont;Jean'),
      settingsOf(['LAST_NAME', 'FIRST_NAME']),
    );

    expect(result.rows).toEqual([
      { lineNumber: 1, lastName: 'Dupont', firstName: 'Jean', rating: 0, bracketNames: [] },
    ]);
  });

  it('splits a full name at the first space in both orders', () => {
    const table = parseDelimitedText('Jean Le Gal;1\nSolo;2');
    const roles: ImportColumnRole[] = ['FULL_NAME', 'IGNORED'];

    const firstThenLast = buildFormImport(table, settingsOf(roles));
    const lastThenFirst = buildFormImport(
      table,
      settingsOf(roles, { fullNameOrder: 'LAST_THEN_FIRST' }),
    );

    expect(firstThenLast.lines[0]).toMatchObject({ firstName: 'Jean', lastName: 'Le Gal' });
    expect(lastThenFirst.lines[0]).toMatchObject({ lastName: 'Jean', firstName: 'Le Gal' });
    expect(firstThenLast.lines[1]?.errorCode).toBe('LAST_NAME_REQUIRED');
    expect(lastThenFirst.lines[1]?.errorCode).toBe('FIRST_NAME_REQUIRED');
  });
});
