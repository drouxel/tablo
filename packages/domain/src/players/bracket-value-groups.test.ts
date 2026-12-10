import { describe, expect, it } from 'vitest';
import { groupBracketValues } from './bracket-value-groups';
import { parseDelimitedText } from './delimited-text';

const ROLES = ['LAST_NAME', 'BRACKETS'] as const;

function group(rows: readonly string[], existing: readonly string[] = []) {
  const table = parseDelimitedText(['Nom;Tableau', ...rows].join('\n'));
  return groupBracketValues(table, true, ROLES, existing);
}

describe('groupBracketValues', () => {
  it('groups spellings that share a normalised key and labels with the most frequent one', () => {
    const groups = group(['a;loisir', 'b;Loisir', 'c;Loisir', 'd;LOISIR ', 'e;Jeune']);

    expect(groups).toEqual([
      {
        key: 'loisir',
        label: 'Loisir',
        memberKeys: ['loisir'],
        rawValues: ['Loisir', 'loisir', 'LOISIR'],
        cellCount: 4,
        suggestedBracketName: null,
      },
      {
        key: 'jeune',
        label: 'Jeune',
        memberKeys: ['jeune'],
        rawValues: ['Jeune'],
        cellCount: 1,
        suggestedBracketName: null,
      },
    ]);
  });

  it('attaches typos to the most frequent spelling', () => {
    const groups = group([
      'a;Compétition',
      'b;Compétition',
      'c;Compétiton',
      'd;Compétion',
      'e;Competition',
    ]);

    expect(groups).toHaveLength(1);
    expect(groups[0]?.key).toBe('competition');
    expect(groups[0]?.memberKeys).toEqual(['competition', 'competiton', 'competion']);
    expect(groups[0]?.cellCount).toBe(5);
  });

  it('never merges short keys that differ', () => {
    expect(group(['a;Open', 'b;Oven'])).toHaveLength(2);
  });

  it('splits multi-value cells and counts a cell once per group', () => {
    const groups = group(['a;Open, Loisir', 'b;"Open;open"', 'c;Loisir']);

    expect(groups.map((entry) => [entry.key, entry.cellCount])).toEqual([
      ['open', 2],
      ['loisir', 2],
    ]);
  });

  it('ignores empty cells and values without letters or digits', () => {
    expect(group(['a;', 'b; - ,', 'c;Open'])).toHaveLength(1);
  });

  it('suggests the existing bracket with the same key, then a close one, else nothing', () => {
    const groups = group(
      ['a;competition', 'b;Loisirs', 'c;Dames'],
      ['Compétition', 'Loisir', 'Seniors'],
    );

    expect(groups.map((entry) => entry.suggestedBracketName)).toEqual([
      'Compétition',
      'Loisir',
      null,
    ]);
  });

  it('prefers an exact match over a close one', () => {
    const groups = group(['a;Loisirs'], ['Loisir', 'Loisirs']);

    expect(groups[0]?.suggestedBracketName).toBe('Loisirs');
  });

  it('returns no group without a brackets column', () => {
    const table = parseDelimitedText('Nom;Prénom\na;b');

    expect(groupBracketValues(table, true, ['LAST_NAME', 'FIRST_NAME'], [])).toEqual([]);
  });

  it('reads the first row as data without a heading', () => {
    const table = parseDelimitedText('Dupont;Open\nMartin;Open');

    expect(groupBracketValues(table, false, ROLES, [])[0]?.cellCount).toBe(2);
  });
});
