import { describe, expect, it } from 'vitest';
import { findRegistrationConflict } from './registration-policy';

const bracket = (id: string, exclusiveGroup: string | null = null) => ({ id, exclusiveGroup });

describe('findRegistrationConflict', () => {
  it('never conflicts with the unlimited policy', () => {
    expect(
      findRegistrationConflict(
        { kind: 'UNLIMITED' },
        [bracket('a'), bracket('b'), bracket('c')],
        bracket('d'),
      ),
    ).toBeNull();
  });

  it('allows a player under the maximum of brackets', () => {
    expect(
      findRegistrationConflict(
        { kind: 'MAX_N', maximumBracketsPerPlayer: 2 },
        [bracket('a')],
        bracket('b'),
      ),
    ).toBeNull();
  });

  it('reports the maximum once it is reached', () => {
    expect(
      findRegistrationConflict(
        { kind: 'MAX_N', maximumBracketsPerPlayer: 2 },
        [bracket('a'), bracket('b')],
        bracket('c'),
      ),
    ).toEqual({ kind: 'MAX_BRACKETS_REACHED', maximumBracketsPerPlayer: 2 });
  });

  it('lists the brackets of the same exclusive group', () => {
    expect(
      findRegistrationConflict(
        { kind: 'EXCLUSIVE_GROUPS' },
        [bracket('a', 'matin'), bracket('b', 'après-midi'), bracket('c', 'matin')],
        bracket('d', 'matin'),
      ),
    ).toEqual({ kind: 'EXCLUSIVE_GROUP_CONFLICT', conflictingBracketIds: ['a', 'c'] });
  });

  it('allows brackets of other groups and brackets without group', () => {
    const current = [bracket('a', 'matin'), bracket('b')];

    expect(
      findRegistrationConflict({ kind: 'EXCLUSIVE_GROUPS' }, current, bracket('c', 'soir')),
    ).toBeNull();
    expect(
      findRegistrationConflict({ kind: 'EXCLUSIVE_GROUPS' }, current, bracket('d')),
    ).toBeNull();
  });
});
