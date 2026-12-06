import { describe, expect, it } from 'vitest';
import {
  INVALID_PIN_MESSAGE,
  TOO_MANY_ATTEMPTS_MESSAGE,
  isTournamentNotFoundFailure,
  resolveLoginFailure,
} from './referee-login-messages.helper';

describe('resolveLoginFailure', () => {
  it('flags a refused PIN on the PIN field', () => {
    expect(resolveLoginFailure({ kind: 'api', code: 'INVALID_PIN', violations: [] })).toEqual({
      pinErrorMessage: INVALID_PIN_MESSAGE,
      formMessage: null,
    });
  });

  it('explains a rate limit with a general message', () => {
    expect(resolveLoginFailure({ kind: 'api', code: 'TOO_MANY_REQUESTS', violations: [] })).toEqual(
      {
        pinErrorMessage: null,
        formMessage: TOO_MANY_ATTEMPTS_MESSAGE,
      },
    );
  });

  it('describes other failures generically', () => {
    expect(resolveLoginFailure({ kind: 'network' })).toEqual({
      pinErrorMessage: null,
      formMessage: 'Impossible de joindre le serveur. Réessayez.',
    });
  });
});

describe('isTournamentNotFoundFailure', () => {
  it('recognizes an unknown tournament', () => {
    expect(
      isTournamentNotFoundFailure({ kind: 'api', code: 'TOURNAMENT_NOT_FOUND', violations: [] }),
    ).toBe(true);
    expect(isTournamentNotFoundFailure({ kind: 'network' })).toBe(false);
  });
});
