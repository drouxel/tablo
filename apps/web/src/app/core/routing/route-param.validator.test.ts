import { describe, expect, it } from 'vitest';
import { isEntityIdParam, isTableNumberParam, isTournamentIdParam } from './route-param.validator';

describe('isTournamentIdParam', () => {
  it('accepts a UUID v7', () => {
    expect(isTournamentIdParam('0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2b')).toBe(true);
  });

  it.each([null, '', 'tournoi', '0190a1b2-c3d4-4e5f-8a6b-7c8d9e0f1a2b'])('rejects %s', (value) => {
    expect(isTournamentIdParam(value)).toBe(false);
  });
});

describe('isTableNumberParam', () => {
  it.each(['1', '7', '64'])('accepts %s', (value) => {
    expect(isTableNumberParam(value)).toBe(true);
  });

  it.each([null, '', '0', '65', '-3', '1.5', '07', 'abc', '1e1', ' 7'])('rejects %s', (value) => {
    expect(isTableNumberParam(value)).toBe(false);
  });
});

describe('isEntityIdParam', () => {
  it('accepts a UUID v7', () => {
    expect(isEntityIdParam('0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2b')).toBe(true);
  });

  it.each([null, '', 'tableau', '0190a1b2-c3d4-4e5f-8a6b-7c8d9e0f1a2b'])('rejects %s', (value) => {
    expect(isEntityIdParam(value)).toBe(false);
  });
});
