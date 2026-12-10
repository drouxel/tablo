import { describe, expect, it } from 'vitest';
import { splitBracketCell } from './bracket-values';

describe('splitBracketCell', () => {
  it('splits on commas and semicolons and cleans each value', () => {
    expect(splitBracketCell(' Open ,  Loisir  Jeune;;')).toEqual(['Open', 'Loisir Jeune']);
  });

  it('returns nothing for an empty cell', () => {
    expect(splitBracketCell('  ')).toEqual([]);
  });
});
