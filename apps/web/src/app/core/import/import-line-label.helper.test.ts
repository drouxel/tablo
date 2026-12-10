import type { FormImportLine, FormImportResult } from '@tablo/domain';
import { describe, expect, it } from 'vitest';
import {
  describeFormImportLine,
  describeFormImportSummary,
  isFormImportAnomaly,
  summarizeFormImport,
} from './import-line-label.helper';

function buildLine(overrides: Partial<FormImportLine>): FormImportLine {
  return {
    lineNumber: 2,
    status: 'IMPORTED',
    lastName: 'Martin',
    firstName: 'Lucas',
    rating: 0,
    bracketNames: [],
    errorCode: null,
    keptLineNumber: null,
    hasDifferentBrackets: false,
    ...overrides,
  };
}

describe('describeFormImportLine', () => {
  it('describes every status in French', () => {
    expect(describeFormImportLine(buildLine({}))).toBe('OK');
    expect(describeFormImportLine(buildLine({ status: 'EXCLUDED' }))).toBe('Écartée');
    expect(describeFormImportLine(buildLine({ status: 'BLANK' }))).toBe('Ligne vide ignorée');
    expect(
      describeFormImportLine(buildLine({ status: 'ERROR', errorCode: 'FIRST_NAME_REQUIRED' })),
    ).toBe('Erreur : Le prénom est manquant.');
    expect(
      describeFormImportLine(buildLine({ status: 'ERROR', errorCode: 'RATING_INVALID' })),
    ).toBe('Erreur : Le niveau doit être un entier supérieur ou égal à 0.');
  });

  it('names the kept line of a duplicate and flags different brackets', () => {
    const duplicate = buildLine({ status: 'DUPLICATE_IGNORED', keptLineNumber: 4 });

    expect(describeFormImportLine(duplicate)).toBe('Doublon de la ligne 4 — ignoré');
    expect(describeFormImportLine({ ...duplicate, hasDifferentBrackets: true })).toBe(
      'Doublon de la ligne 4 — ignoré (tableaux différents)',
    );
  });
});

describe('isFormImportAnomaly', () => {
  it('flags everything but imported and blank lines', () => {
    expect(isFormImportAnomaly(buildLine({}))).toBe(false);
    expect(isFormImportAnomaly(buildLine({ status: 'BLANK' }))).toBe(false);
    expect(isFormImportAnomaly(buildLine({ status: 'ERROR' }))).toBe(true);
    expect(isFormImportAnomaly(buildLine({ status: 'DUPLICATE_IGNORED' }))).toBe(true);
    expect(isFormImportAnomaly(buildLine({ status: 'EXCLUDED' }))).toBe(true);
  });
});

describe('summarizeFormImport', () => {
  const result: FormImportResult = {
    lines: [
      buildLine({ lineNumber: 2 }),
      buildLine({ lineNumber: 3, status: 'BLANK' }),
      buildLine({ lineNumber: 4, status: 'DUPLICATE_IGNORED' }),
      buildLine({ lineNumber: 5, status: 'ERROR' }),
    ],
    rows: [
      {
        lineNumber: 2,
        lastName: 'Martin',
        firstName: 'Lucas',
        rating: 0,
        bracketNames: ['A', 'B'],
      },
    ],
  };

  it('counts players, registrations and anomalies', () => {
    expect(summarizeFormImport(result)).toEqual({
      playerCount: 1,
      registrationCount: 2,
      blankCount: 1,
      duplicateCount: 1,
      excludedCount: 0,
      errorCount: 1,
    });
  });

  it('words the counters and omits empty anomaly counters', () => {
    expect(describeFormImportSummary(summarizeFormImport(result))).toEqual([
      '1 joueur à importer',
      '2 inscriptions',
      '1 ligne vide ignorée',
      '1 doublon ignoré',
      '1 erreur',
    ]);
  });
});
