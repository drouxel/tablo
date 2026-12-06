import { describe, expect, it } from 'vitest';
import { buildPlayerKey, findPlayerViolations, normalizePersonName } from './player-rules';

describe('findPlayerViolations', () => {
  const validPlayer = { firstName: 'Lucas', lastName: 'Martin', rating: 1790 };

  it('accepts a valid player and a zero rating', () => {
    expect(findPlayerViolations(validPlayer)).toEqual([]);
    expect(findPlayerViolations({ ...validPlayer, rating: 0 })).toEqual([]);
  });

  it('requires both names, ignoring surrounding spaces', () => {
    expect(findPlayerViolations({ ...validPlayer, firstName: '  ', lastName: '' })).toEqual([
      'FIRST_NAME_REQUIRED',
      'LAST_NAME_REQUIRED',
    ]);
  });

  it('rejects a name longer than 80 characters', () => {
    expect(findPlayerViolations({ ...validPlayer, lastName: 'a'.repeat(81) })).toEqual([
      'NAME_TOO_LONG',
    ]);
    expect(findPlayerViolations({ ...validPlayer, lastName: 'a'.repeat(80) })).toEqual([]);
  });

  it.each([-1, 12.5, Number.NaN])('rejects the rating %s', (rating) => {
    expect(findPlayerViolations({ ...validPlayer, rating })).toEqual(['RATING_INVALID']);
  });
});

describe('normalizePersonName', () => {
  it('trims and collapses inner spaces', () => {
    expect(normalizePersonName('  Jean   Pierre ')).toBe('Jean Pierre');
  });
});

describe('buildPlayerKey', () => {
  it('ignores case, accents and extra spaces', () => {
    expect(buildPlayerKey('  Léa ', 'MARTIN')).toBe(buildPlayerKey('lea', 'Martin'));
  });

  it('tells apart two different players', () => {
    expect(buildPlayerKey('Lucas', 'Martin')).not.toBe(buildPlayerKey('Hugo', 'Martin'));
  });
});
