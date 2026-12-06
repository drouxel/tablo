import { describe, expect, it } from 'vitest';
import {
  MULTI_BRACKET_POLICY_OPTIONS,
  SCORE_ENTRY_MODE_OPTIONS,
  describeMultiBracketPolicy,
  describeScoreEntryMode,
  formatTableCount,
} from './tournament-labels.helper';

describe('describeMultiBracketPolicy', () => {
  it.each([
    [{ kind: 'UNLIMITED' }, 'Illimité'],
    [{ kind: 'EXCLUSIVE_GROUPS' }, 'Groupes de tableaux exclusifs'],
    [{ kind: 'MAX_N', maximumBracketsPerPlayer: 2 }, 'Maximum 2 tableaux par joueur'],
    [{ kind: 'MAX_N', maximumBracketsPerPlayer: 1 }, 'Maximum 1 tableau par joueur'],
  ] as const)('describes %j', (policy, expectedLabel) => {
    expect(describeMultiBracketPolicy(policy)).toBe(expectedLabel);
  });
});

describe('describeScoreEntryMode', () => {
  it.each([
    ['QR_CODE', 'Code QR de la table'],
    ['PAPER_SHEET', 'Feuille de match papier'],
    ['HYBRID', 'Code QR et feuille papier'],
  ] as const)('describes %s', (mode, expectedLabel) => {
    expect(describeScoreEntryMode(mode)).toBe(expectedLabel);
  });
});

describe('choice options', () => {
  it('offers every policy and score entry mode', () => {
    expect(MULTI_BRACKET_POLICY_OPTIONS.map((option) => option.value)).toEqual([
      'UNLIMITED',
      'MAX_N',
      'EXCLUSIVE_GROUPS',
    ]);
    expect(SCORE_ENTRY_MODE_OPTIONS.map((option) => option.value)).toEqual([
      'QR_CODE',
      'PAPER_SHEET',
      'HYBRID',
    ]);
  });
});

describe('formatTableCount', () => {
  it('pluralizes from two tables', () => {
    expect(formatTableCount(1)).toBe('1 table');
    expect(formatTableCount(12)).toBe('12 tables');
  });
});
