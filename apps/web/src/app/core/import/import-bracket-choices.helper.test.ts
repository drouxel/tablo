import type { BracketValueGroup } from '@tablo/domain';
import { describe, expect, it } from 'vitest';
import {
  areAllGroupsChosen,
  buildBracketChoices,
  resolveBracketSelection,
} from './import-bracket-choices.helper';

function buildGroup(
  key: string,
  memberKeys: string[],
  suggestion: string | null,
): BracketValueGroup {
  return {
    key,
    label: key,
    memberKeys,
    rawValues: memberKeys,
    cellCount: 1,
    suggestedBracketName: suggestion,
  };
}

const GROUPS = [
  buildGroup('competition', ['competition', 'competiton'], 'Compétition'),
  buildGroup('loisir', ['loisir'], null),
];
const AVAILABLE = new Set(['Compétition', 'Loisir']);

describe('resolveBracketSelection', () => {
  it('preselects suggestions and leaves unsuggested groups unchosen', () => {
    const selection = resolveBracketSelection(GROUPS, new Map(), {}, AVAILABLE);

    expect(selection.get('competition')).toBe('Compétition');
    expect(selection.has('loisir')).toBe(false);
    expect(areAllGroupsChosen(GROUPS, selection)).toBe(false);
  });

  it('keeps previous choices over stored ones and suggestions', () => {
    const previous = new Map([['competition', null]]);

    const selection = resolveBracketSelection(
      GROUPS,
      previous,
      { competiton: 'Loisir' },
      AVAILABLE,
    );

    expect(selection.get('competition')).toBeNull();
  });

  it('restores stored choices through any member key and ignores vanished brackets', () => {
    const selection = resolveBracketSelection(
      GROUPS,
      new Map(),
      { competiton: 'Loisir', loisir: 'Supprimé' },
      AVAILABLE,
    );

    expect(selection.get('competition')).toBe('Loisir');
    expect(selection.has('loisir')).toBe(false);
  });

  it('keeps a stored « Ne pas inscrire » even when a bracket is suggested', () => {
    const selection = resolveBracketSelection(GROUPS, new Map(), { competition: null }, AVAILABLE);

    expect(selection.get('competition')).toBeNull();
  });
  it('restores an explicit « Ne pas inscrire »', () => {
    const selection = resolveBracketSelection(GROUPS, new Map(), { loisir: null }, AVAILABLE);

    expect(selection.get('loisir')).toBeNull();
    expect(areAllGroupsChosen(GROUPS, selection)).toBe(true);
  });
});

describe('buildBracketChoices', () => {
  it('maps every member key to the chosen bracket', () => {
    const choices = buildBracketChoices(
      GROUPS,
      new Map([
        ['competition', 'Compétition'],
        ['loisir', null],
      ]),
    );

    expect([...choices]).toEqual([
      ['competition', 'Compétition'],
      ['competiton', 'Compétition'],
      ['loisir', null],
    ]);
  });
});
