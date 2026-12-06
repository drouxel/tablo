import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import {
  NETWORK_FAILURE_MESSAGE,
  UNEXPECTED_FAILURE_MESSAGE,
  describeGenericFailure,
  isApiFailureWithCode,
  toApiFailure,
} from './api-failure.helper';

describe('toApiFailure', () => {
  it('reports a network failure when the server cannot be reached', () => {
    expect(toApiFailure(new HttpErrorResponse({ status: 0 }))).toEqual({ kind: 'network' });
  });

  it('reads the error code and violations of an API error body', () => {
    const error = new HttpErrorResponse({
      status: 400,
      error: { error: 'INVALID_TOURNAMENT_CONFIGURATION', violations: ['NAME_REQUIRED'] },
    });

    expect(toApiFailure(error)).toEqual({
      kind: 'api',
      code: 'INVALID_TOURNAMENT_CONFIGURATION',
      violations: ['NAME_REQUIRED'],
      body: { error: 'INVALID_TOURNAMENT_CONFIGURATION', violations: ['NAME_REQUIRED'] },
    });
  });

  it('defaults to no violation', () => {
    const error = new HttpErrorResponse({ status: 401, error: { error: 'INVALID_PIN' } });

    expect(toApiFailure(error)).toEqual({
      kind: 'api',
      code: 'INVALID_PIN',
      violations: [],
      body: { error: 'INVALID_PIN' },
    });
  });

  it('treats an error body outside the contract as unexpected', () => {
    expect(toApiFailure(new HttpErrorResponse({ status: 502, error: '<html>' }))).toEqual({
      kind: 'unexpected',
    });
  });

  it('treats anything that is not an HTTP error as unexpected', () => {
    expect(toApiFailure(new Error('boom'))).toEqual({ kind: 'unexpected' });
  });
});

describe('describeGenericFailure', () => {
  it('asks to retry after a network failure', () => {
    expect(describeGenericFailure({ kind: 'network' })).toBe(NETWORK_FAILURE_MESSAGE);
    expect(NETWORK_FAILURE_MESSAGE).toBe('Impossible de joindre le serveur. Réessayez.');
  });

  it('uses a neutral message for other failures', () => {
    expect(describeGenericFailure({ kind: 'unexpected' })).toBe(UNEXPECTED_FAILURE_MESSAGE);
    expect(describeGenericFailure({ kind: 'api', code: 'X', violations: [] })).toBe(
      UNEXPECTED_FAILURE_MESSAGE,
    );
  });
});

describe('isApiFailureWithCode', () => {
  it('matches only API failures carrying the code', () => {
    const failure = { kind: 'api', code: 'INVALID_PIN', violations: [] } as const;

    expect(isApiFailureWithCode(failure, 'INVALID_PIN')).toBe(true);
    expect(isApiFailureWithCode(failure, 'UNAUTHORIZED')).toBe(false);
    expect(isApiFailureWithCode({ kind: 'network' }, 'INVALID_PIN')).toBe(false);
  });
});
