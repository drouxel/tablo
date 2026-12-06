import { describe, expect, it } from 'vitest';
import {
  buildTableNumbers,
  findTournamentConfigurationViolations,
  formatTableLabel,
  type TournamentConfiguration,
} from './tournament-configuration';

const VALID_CONFIGURATION: TournamentConfiguration = {
  name: 'Tournoi Interne Automne',
  date: '2026-11-28',
  tableCount: 12,
  multiBracketPolicy: { kind: 'MAX_N', maximumBracketsPerPlayer: 2 },
  scoreEntryMode: 'HYBRID',
};

function violationsOf(overrides: Partial<TournamentConfiguration>) {
  return findTournamentConfigurationViolations({ ...VALID_CONFIGURATION, ...overrides });
}

describe('findTournamentConfigurationViolations', () => {
  it('accepts a valid configuration', () => {
    expect(violationsOf({})).toEqual([]);
  });

  it('requires a non blank name', () => {
    expect(violationsOf({ name: '   ' })).toEqual(['NAME_REQUIRED']);
  });

  it('rejects a name longer than 120 characters', () => {
    expect(violationsOf({ name: 'a'.repeat(121) })).toEqual(['NAME_TOO_LONG']);
    expect(violationsOf({ name: 'a'.repeat(120) })).toEqual([]);
  });

  it.each(['2026-02-30', '2026-13-01', '28/11/2026', '', '2026-11-28T10:00:00Z'])(
    'rejects the invalid date "%s"',
    (date) => {
      expect(violationsOf({ date })).toEqual(['DATE_INVALID']);
    },
  );

  it('accepts a leap day', () => {
    expect(violationsOf({ date: '2028-02-29' })).toEqual([]);
  });

  it.each([0, 65, 1.5, -3, Number.NaN])('rejects the table count %s', (tableCount) => {
    expect(violationsOf({ tableCount })).toEqual(['TABLE_COUNT_OUT_OF_RANGE']);
  });

  it.each([1, 64])('accepts the boundary table count %i', (tableCount) => {
    expect(violationsOf({ tableCount })).toEqual([]);
  });

  it.each([0, -1, 2.5])('rejects %s brackets per player', (maximumBracketsPerPlayer) => {
    expect(
      violationsOf({ multiBracketPolicy: { kind: 'MAX_N', maximumBracketsPerPlayer } }),
    ).toEqual(['MAXIMUM_BRACKETS_PER_PLAYER_INVALID']);
  });

  it.each([{ kind: 'UNLIMITED' as const }, { kind: 'EXCLUSIVE_GROUPS' as const }])(
    'accepts the $kind policy',
    (multiBracketPolicy) => {
      expect(violationsOf({ multiBracketPolicy })).toEqual([]);
    },
  );

  it('reports every violated rule at once', () => {
    expect(violationsOf({ name: '', tableCount: 0 })).toEqual([
      'NAME_REQUIRED',
      'TABLE_COUNT_OUT_OF_RANGE',
    ]);
  });
});

describe('buildTableNumbers', () => {
  it('numbers the tables from 1 to the table count', () => {
    expect(buildTableNumbers(4)).toEqual([1, 2, 3, 4]);
  });
});

describe('formatTableLabel', () => {
  it.each([
    [7, 'T07'],
    [12, 'T12'],
    [64, 'T64'],
  ])('formats table %i as %s', (tableNumber, expectedLabel) => {
    expect(formatTableLabel(tableNumber)).toBe(expectedLabel);
  });
});
