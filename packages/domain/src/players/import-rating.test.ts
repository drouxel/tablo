import { describe, expect, it } from 'vitest';
import { isNumericCell, parseImportRating } from './import-rating';

describe('parseImportRating', () => {
  it.each([
    ['', 0],
    ['   ', 0],
    ['1200', 1200],
    ['1 200', 1200],
    ['1200,5', 1200],
    ['1200.9', 1200],
  ])('reads %j as %d', (text, expected) => {
    expect(parseImportRating(text)).toBe(expected);
  });

  it.each(['abc', '12a', '-5', '1,2,3'])('rejects %j', (text) => {
    expect(parseImportRating(text)).toBeNull();
  });
});

describe('isNumericCell', () => {
  it('is true only for a non-empty number', () => {
    expect(isNumericCell('650')).toBe(true);
    expect(isNumericCell('')).toBe(false);
    expect(isNumericCell('Open')).toBe(false);
  });
});
