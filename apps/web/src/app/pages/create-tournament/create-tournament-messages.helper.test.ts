import { describe, expect, it } from 'vitest';
import {
  CREATE_TOURNAMENT_ERROR_MESSAGES,
  INVALID_FORM_MESSAGE,
  resolveCreationFailure,
} from './create-tournament-messages.helper';

describe('CREATE_TOURNAMENT_ERROR_MESSAGES', () => {
  it('writes the rules of the domain in French', () => {
    expect(CREATE_TOURNAMENT_ERROR_MESSAGES.TABLE_COUNT_OUT_OF_RANGE).toBe(
      'Saisissez un nombre de tables entre 1 et 64.',
    );
    expect(CREATE_TOURNAMENT_ERROR_MESSAGES.PIN_TOO_SHORT).toBe(
      'Le code PIN doit contenir au moins 4 caractères.',
    );
    expect(CREATE_TOURNAMENT_ERROR_MESSAGES.NAME_TOO_LONG).toContain('120');
    expect(CREATE_TOURNAMENT_ERROR_MESSAGES.CREATION_KEY_INVALID).toBe(
      'Cette clé de création est incorrecte.',
    );
  });

  it('never uses an exclamation mark', () => {
    for (const message of Object.values(CREATE_TOURNAMENT_ERROR_MESSAGES)) {
      expect(message).not.toContain('!');
    }
  });
});

describe('resolveCreationFailure', () => {
  it('flags a wrong creation key on its field', () => {
    expect(
      resolveCreationFailure({ kind: 'api', code: 'CREATION_KEY_INVALID', violations: [] }),
    ).toEqual({ fieldErrors: { creationKey: 'CREATION_KEY_INVALID' }, formMessage: null });
  });

  it('maps server violations to the fields', () => {
    expect(
      resolveCreationFailure({
        kind: 'api',
        code: 'INVALID_TOURNAMENT_CONFIGURATION',
        violations: ['NAME_REQUIRED', 'PIN_TOO_SHORT'],
      }),
    ).toEqual({ fieldErrors: { name: 'NAME_REQUIRED', pin: 'PIN_TOO_SHORT' }, formMessage: null });
  });

  it.each([[[]], [['NAME_REQUIRED', 'SOMETHING_NEW']]])(
    'adds a general message when the violations %j cannot be explained',
    (violations) => {
      const outcome = resolveCreationFailure({
        kind: 'api',
        code: 'INVALID_TOURNAMENT_CONFIGURATION',
        violations,
      });

      expect(outcome.formMessage).toBe(INVALID_FORM_MESSAGE);
    },
  );

  it('describes a network failure without field errors', () => {
    expect(resolveCreationFailure({ kind: 'network' })).toEqual({
      fieldErrors: {},
      formMessage: 'Impossible de joindre le serveur. Réessayez.',
    });
  });
});
