import { describe, expect, it } from 'vitest';
import type { ApiFailure } from '../api/api-failure';
import { UNEXPECTED_FAILURE_MESSAGE } from '../api/api-failure.helper';
import {
  describePlayerActionFailure,
  readImportRejection,
  readRegistrationConflict,
} from './player-failure.helper';

function apiFailure(code: string, body?: unknown): ApiFailure {
  return { kind: 'api', code, violations: [], body };
}

describe('describePlayerActionFailure', () => {
  it('explains a player in a started bracket', () => {
    expect(describePlayerActionFailure(apiFailure('PLAYER_IN_STARTED_BRACKET'))).toBe(
      'Ce joueur est inscrit à un tableau démarré. Il ne peut pas être supprimé.',
    );
  });

  it.each([
    'PLAYER_NOT_FOUND',
    'BRACKET_NOT_FOUND',
    'BRACKET_NOT_EDITABLE',
    'ALREADY_REGISTERED',
    'NOT_REGISTERED',
  ])('has a specific message for %s', (code) => {
    expect(describePlayerActionFailure(apiFailure(code))).not.toBe(UNEXPECTED_FAILURE_MESSAGE);
  });

  it('uses the generic message for anything else', () => {
    expect(describePlayerActionFailure(apiFailure('AUTRE'))).toBe(UNEXPECTED_FAILURE_MESSAGE);
    expect(describePlayerActionFailure({ kind: 'unexpected' })).toBe(UNEXPECTED_FAILURE_MESSAGE);
  });
});

describe('readRegistrationConflict', () => {
  it('reads the conflict of a policy refusal', () => {
    const conflict = { kind: 'MAX_BRACKETS_REACHED', maximumBracketsPerPlayer: 2 };

    expect(
      readRegistrationConflict(
        apiFailure('REGISTRATION_POLICY_CONFLICT', { error: 'X', conflict }),
      ),
    ).toEqual(conflict);
  });

  it('ignores another failure or a body outside the contract', () => {
    expect(readRegistrationConflict(apiFailure('ALREADY_REGISTERED'))).toBeNull();
    expect(readRegistrationConflict(apiFailure('REGISTRATION_POLICY_CONFLICT', {}))).toBeNull();
    expect(readRegistrationConflict({ kind: 'network' })).toBeNull();
  });
});

describe('readImportRejection', () => {
  it('reads the line errors of a rejected import', () => {
    const body = {
      error: 'PLAYER_IMPORT_REJECTED',
      lineErrors: [{ lineNumber: 3, code: 'UNKNOWN_BRACKET', detail: 'Dames' }],
      hasOnlyForceableErrors: false,
    };

    expect(readImportRejection(apiFailure('PLAYER_IMPORT_REJECTED', body))).toEqual(body);
  });

  it('ignores another failure or a body outside the contract', () => {
    expect(readImportRejection(apiFailure('AUTRE'))).toBeNull();
    expect(readImportRejection(apiFailure('PLAYER_IMPORT_REJECTED', { error: 'X' }))).toBeNull();
  });
});
