import { describe, expect, it } from 'vitest';
import {
  buildBracketNameKey,
  findBracketConfigurationViolations,
  type BracketConfiguration,
} from './bracket-configuration';

const POOLS_THEN_BRACKET: BracketConfiguration = {
  name: 'Toutes Catégories',
  format: 'POULES_PUIS_TABLEAU',
  setsToWin: 3,
  pointsPerSet: 11,
  exclusiveGroup: null,
  poolPhase: {
    poolSize: 4,
    qualifiersPerPool: 2,
    hasConsolation: true,
    hasMainFullRanking: true,
    hasConsolationFullRanking: true,
  },
};

function violationsOf(overrides: Partial<BracketConfiguration>) {
  return findBracketConfigurationViolations({ ...POOLS_THEN_BRACKET, ...overrides });
}

describe('findBracketConfigurationViolations', () => {
  it('accepts a pools-then-bracket configuration with every option enabled', () => {
    expect(violationsOf({})).toEqual([]);
  });

  it('accepts a direct knockout and a single pool without pool settings', () => {
    expect(violationsOf({ format: 'TABLEAU_DIRECT', poolPhase: null })).toEqual([]);
    expect(violationsOf({ format: 'POULE_UNIQUE', poolPhase: null })).toEqual([]);
  });

  it('requires a name of at most 80 characters', () => {
    expect(violationsOf({ name: ' ' })).toEqual(['NAME_REQUIRED']);
    expect(violationsOf({ name: 'a'.repeat(81) })).toEqual(['NAME_TOO_LONG']);
  });

  it.each([0, 5, 2.5])('rejects %s sets to win', (setsToWin) => {
    expect(violationsOf({ setsToWin })).toEqual(['SETS_TO_WIN_INVALID']);
  });

  it.each([1, 2, 3, 4])('accepts %i sets to win', (setsToWin) => {
    expect(violationsOf({ setsToWin })).toEqual([]);
  });

  it.each([9, 12, 0])('rejects %s points per set', (pointsPerSet) => {
    expect(violationsOf({ pointsPerSet })).toEqual(['POINTS_PER_SET_INVALID']);
  });

  it.each([11, 15, 21])('accepts %i points per set', (pointsPerSet) => {
    expect(violationsOf({ pointsPerSet })).toEqual([]);
  });

  it('accepts a named exclusive group and rejects a blank or oversized one', () => {
    expect(violationsOf({ exclusiveGroup: 'Simultanés' })).toEqual([]);
    expect(violationsOf({ exclusiveGroup: '  ' })).toEqual(['EXCLUSIVE_GROUP_INVALID']);
    expect(violationsOf({ exclusiveGroup: 'a'.repeat(41) })).toEqual(['EXCLUSIVE_GROUP_INVALID']);
  });

  it('requires pool settings for pools-then-bracket and forbids them otherwise', () => {
    expect(violationsOf({ poolPhase: null })).toEqual(['POOL_SETTINGS_REQUIRED']);
    expect(violationsOf({ format: 'TABLEAU_DIRECT' })).toEqual(['POOL_SETTINGS_NOT_ALLOWED']);
  });

  it('rejects a pool size other than 3 or 4', () => {
    const poolPhase = { ...POOLS_THEN_BRACKET.poolPhase!, poolSize: 5 as unknown as 3 };

    expect(violationsOf({ poolPhase })).toEqual(['POOL_SIZE_INVALID']);
  });

  it.each([
    [0, false],
    [1, true],
    [3, true],
    [4, false],
    [1.5, false],
  ])('checks %s qualifiers in pools of 4 (valid: %s)', (qualifiersPerPool, isValid) => {
    const poolPhase = { ...POOLS_THEN_BRACKET.poolPhase!, qualifiersPerPool };

    expect(violationsOf({ poolPhase })).toEqual(isValid ? [] : ['QUALIFIERS_PER_POOL_INVALID']);
  });

  it('requires the consolation to rank the consolation fully', () => {
    const poolPhase = {
      ...POOLS_THEN_BRACKET.poolPhase!,
      hasConsolation: false,
      hasConsolationFullRanking: true,
    };

    expect(violationsOf({ poolPhase })).toEqual(['CONSOLATION_FULL_RANKING_REQUIRES_CONSOLATION']);
  });
});

describe('buildBracketNameKey', () => {
  it('ignores case, accents and extra spaces', () => {
    expect(buildBracketNameKey('  Séniors   Messieurs ')).toBe(
      buildBracketNameKey('seniors messieurs'),
    );
  });
});
