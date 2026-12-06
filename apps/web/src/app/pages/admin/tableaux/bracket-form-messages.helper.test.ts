import { describe, expect, it } from 'vitest';
import type { ApiFailure } from '../../../core/api/api-failure';
import { UNEXPECTED_FAILURE_MESSAGE } from '../../../core/api/api-failure.helper';
import {
  BRACKET_ERROR_MESSAGES,
  INVALID_BRACKET_FORM_MESSAGE,
  resolveBracketSaveFailure,
} from './bracket-form-messages.helper';

function apiFailure(code: string, violations: string[] = []): ApiFailure {
  return { kind: 'api', code, violations };
}

describe('BRACKET_ERROR_MESSAGES', () => {
  it('gives a French sentence without exclamation mark to every code', () => {
    for (const message of Object.values(BRACKET_ERROR_MESSAGES)) {
      expect(message).toMatch(/\.$/);
      expect(message).not.toContain('!');
    }
  });
});

describe('resolveBracketSaveFailure', () => {
  it('flags the name already used on the name field', () => {
    expect(resolveBracketSaveFailure(apiFailure('BRACKET_NAME_ALREADY_USED'))).toEqual({
      fieldErrors: { name: 'NAME_ALREADY_USED' },
      formMessage: null,
    });
  });

  it('maps the violations of an invalid configuration on their fields', () => {
    expect(
      resolveBracketSaveFailure(
        apiFailure('INVALID_BRACKET_CONFIGURATION', ['NAME_REQUIRED', 'POOL_SIZE_INVALID']),
      ),
    ).toEqual({
      fieldErrors: { name: 'NAME_REQUIRED', poolSize: 'POOL_SIZE_INVALID' },
      formMessage: null,
    });
  });

  it('adds a general message when a violation is unknown or missing', () => {
    expect(
      resolveBracketSaveFailure(apiFailure('INVALID_BRACKET_CONFIGURATION', ['AUTRE'])).formMessage,
    ).toBe(INVALID_BRACKET_FORM_MESSAGE);
    expect(resolveBracketSaveFailure(apiFailure('INVALID_BRACKET_CONFIGURATION')).formMessage).toBe(
      INVALID_BRACKET_FORM_MESSAGE,
    );
  });

  it('describes any other failure in a general message', () => {
    expect(resolveBracketSaveFailure(apiFailure('BRACKET_NOT_EDITABLE')).formMessage).toContain(
      'démarré',
    );
    expect(resolveBracketSaveFailure({ kind: 'unexpected' })).toEqual({
      fieldErrors: {},
      formMessage: UNEXPECTED_FAILURE_MESSAGE,
    });
  });
});
