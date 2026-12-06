import { describe, expect, it } from 'vitest';
import { compareRatios, createRatio } from './ratio';

describe('createRatio', () => {
  it('turns the undefined quotient 0/0 into zero', () => {
    expect(createRatio(0, 0)).toEqual({ numerator: 0, denominator: 1 });
  });

  it('keeps any other quotient as is', () => {
    expect(createRatio(4, 3)).toEqual({ numerator: 4, denominator: 3 });
    expect(createRatio(5, 0)).toEqual({ numerator: 5, denominator: 0 });
  });
});

describe('compareRatios', () => {
  it.each([
    [createRatio(4, 3), createRatio(5, 4), 1],
    [createRatio(3, 4), createRatio(4, 4), -1],
    [createRatio(2, 4), createRatio(1, 2), 0],
    [createRatio(3, 3), createRatio(3, 3), 0],
  ])('compares %j with %j', (first, second, expectedSign) => {
    expect(compareRatios(first, second)).toBe(expectedSign);
  });

  it('ranks a quotient without any lost set above every finite quotient', () => {
    expect(compareRatios(createRatio(3, 0), createRatio(1000, 1))).toBe(1);
    expect(compareRatios(createRatio(1000, 1), createRatio(3, 0))).toBe(-1);
  });

  it('considers two infinite quotients equal', () => {
    expect(compareRatios(createRatio(3, 0), createRatio(9, 0))).toBe(0);
  });

  it('ranks the undefined quotient as zero', () => {
    expect(compareRatios(createRatio(0, 0), createRatio(1, 5))).toBe(-1);
    expect(compareRatios(createRatio(0, 0), createRatio(0, 3))).toBe(0);
  });
});
