import { describe, expect, it } from 'vitest';
import { buildFormImport } from './form-import';
import { groupBracketValues } from './bracket-value-groups';
import { parseDelimitedText } from './delimited-text';
import { buildHeaderSignature, detectHeaderRow, suggestColumnRoles } from './import-columns';
import { normalizeImportKey } from './import-key';
import { buildSyntheticFormExport } from './test-support/synthetic-form-export';

const EXISTING_BRACKETS = ['Compétition', 'Jeune', 'Loisir'];

function prepare() {
  const table = parseDelimitedText(buildSyntheticFormExport());
  const hasHeaderRow = detectHeaderRow(table);
  const columnRoles = suggestColumnRoles(table, hasHeaderRow);
  const groups = groupBracketValues(table, hasHeaderRow, columnRoles, EXISTING_BRACKETS);
  return { table, hasHeaderRow, columnRoles, groups };
}

describe('synthetic form export, end to end', () => {
  it('detects the comma, the header row and the column roles', () => {
    const { table, hasHeaderRow, columnRoles } = prepare();

    expect(table.delimiter).toBe(',');
    expect(table.records).toHaveLength(62);
    expect(hasHeaderRow).toBe(true);
    expect(columnRoles).toEqual([
      'IGNORED',
      'LAST_NAME',
      'FIRST_NAME',
      'IGNORED',
      'IGNORED',
      'BRACKETS',
      'IGNORED',
      'IGNORED',
      'IGNORED',
    ]);
  });

  it('builds a stable signature from the headings', () => {
    const headerCells = parseDelimitedText(buildSyntheticFormExport()).records[0]?.cells ?? [];

    expect(buildHeaderSignature(headerCells)).toBe(
      'horodateur|nom|prenom|telephone|courriel|tableau|present',
    );
  });

  it('groups the eleven spellings into three brackets', () => {
    const { groups } = prepare();

    expect(groups.map((group) => [group.label, group.cellCount])).toEqual([
      ['Loisir', 31],
      ['Compétition', 17],
      ['Jeune', 12],
    ]);
    const competition = groups[1];
    expect(competition?.memberKeys[0]).toBe('competition');
    expect(competition?.rawValues).toHaveLength(5);
  });

  it('suggests the existing brackets', () => {
    const { groups } = prepare();

    expect(groups.map((group) => group.suggestedBracketName)).toEqual([
      'Loisir',
      'Compétition',
      'Jeune',
    ]);
  });

  it('imports every player once, with no phone or email', () => {
    const { table, hasHeaderRow, columnRoles, groups } = prepare();
    const bracketChoices = new Map<string, string | null>();
    groups.forEach((group) =>
      group.memberKeys.forEach((key) => bracketChoices.set(key, group.suggestedBracketName)),
    );

    const result = buildFormImport(table, {
      hasHeaderRow,
      columnRoles,
      fullNameOrder: 'FIRST_THEN_LAST',
      bracketChoices,
      excludedLineNumbers: new Set(),
    });

    const countOf = (status: string) =>
      result.lines.filter((line) => line.status === status).length;
    expect(result.lines).toHaveLength(61);
    expect(countOf('IMPORTED')).toBe(59);
    expect(countOf('BLANK')).toBe(1);
    expect(countOf('DUPLICATE_IGNORED')).toBe(1);
    expect(result.rows).toHaveLength(59);
    const duplicate = result.lines.find((line) => line.status === 'DUPLICATE_IGNORED');
    expect(duplicate).toMatchObject({
      lineNumber: 43,
      keptLineNumber: 12,
      hasDifferentBrackets: false,
    });
    expect(result.rows.every((row) => row.bracketNames.length === 1)).toBe(true);
    expect(result.rows.map((row) => row.lastName)).toContain('Plusquellec');
    expect(result.rows.map((row) => row.lastName)).toContain('Tohier 1');
    expect(result.rows.map((row) => row.lastName)).toContain('Le Gal');
    const serialized = JSON.stringify(result);
    expect(serialized).not.toContain('example.invalid');
    expect(serialized).not.toContain('06 00 00');
    expect(normalizeImportKey(serialized)).not.toContain('oui');
  });
});
