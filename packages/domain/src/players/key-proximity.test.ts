import { describe, expect, it } from 'vitest';
import { areKeysClose, computeEditDistance } from './key-proximity';

describe('computeEditDistance', () => {
  it.each([
    ['', '', 0],
    ['abc', '', 3],
    ['', 'abc', 3],
    ['abc', 'abc', 0],
    ['abc', 'abd', 1],
    ['abc', 'ab', 1],
    ['ab', 'abc', 1],
    ['competition', 'competiton', 1],
    ['competition', 'competion', 2],
    ['abcd', 'acbd', 1],
    ['ca', 'abc', 3],
  ])('between %j and %j is %d', (first, second, expected) => {
    expect(computeEditDistance(first, second)).toBe(expected);
  });
});

describe('areKeysClose', () => {
  it('tolerates nothing on short keys', () => {
    expect(areKeysClose('open', 'oven')).toBe(false);
    expect(areKeysClose('open', 'open')).toBe(true);
  });

  it('tolerates one typo up to eight characters', () => {
    expect(areKeysClose('loisir', 'loisirs')).toBe(true);
    expect(areKeysClose('loisir', 'loisrrs')).toBe(false);
  });

  it('tolerates two typos beyond eight characters', () => {
    expect(areKeysClose('competition', 'competion')).toBe(true);
    expect(areKeysClose('competition', 'competi')).toBe(false);
  });
});
