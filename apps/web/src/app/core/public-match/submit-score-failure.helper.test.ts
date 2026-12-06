import { describe, expect, it } from 'vitest';
import type { ApiFailure } from '../api/api-failure';
import { describeSubmitScoreFailure, toSubmitScoreFailure } from './submit-score-failure.helper';

function apiFailure(code: string, violations: string[] = []): ApiFailure {
  return { kind: 'api', code, violations };
}

describe('toSubmitScoreFailure', () => {
  it('parses the score violations and drops unknown ones', () => {
    const failure = toSubmitScoreFailure(
      apiFailure('INVALID_MATCH_SCORE', [
        'INVALID_SET:3:TWO_POINT_LEAD_REQUIRED',
        'SETS_AFTER_MATCH_END:5',
        'MATCH_NOT_FINISHED',
        'SOMETHING_ELSE',
      ]),
    );

    expect(failure).toEqual({
      kind: 'invalid-score',
      violations: [
        { code: 'INVALID_SET', setNumber: 3, setViolation: 'TWO_POINT_LEAD_REQUIRED' },
        { code: 'SETS_AFTER_MATCH_END', setNumber: 5 },
        { code: 'MATCH_NOT_FINISHED' },
      ],
    });
  });

  it.each([
    ['SCORE_ENTRY_DISABLED', 'entry-disabled'],
    ['INVALID_MATCH_STATE', 'state-changed'],
    ['TOO_MANY_REQUESTS', 'rate-limited'],
    ['MATCH_NOT_FOUND', 'not-found'],
  ])('maps %s to %s', (code, kind) => {
    expect(toSubmitScoreFailure(apiFailure(code)).kind).toBe(kind);
  });

  it.each<ApiFailure>([{ kind: 'network' }, { kind: 'unexpected' }, apiFailure('OTHER')])(
    'keeps %o as a technical failure',
    (failure) => {
      expect(toSubmitScoreFailure(failure)).toEqual({ kind: 'technical', failure });
    },
  );
});

describe('describeSubmitScoreFailure', () => {
  it.each([
    [
      { kind: 'invalid-score', violations: [] },
      'Le score est refusé. Corrigez les manches signalées.',
    ],
    [
      { kind: 'entry-disabled' },
      'La saisie par QR code est désactivée. Donnez la feuille au juge-arbitre.',
    ],
    [{ kind: 'state-changed' }, "Ce match a changé entre-temps. L'écran est à jour."],
    [{ kind: 'rate-limited' }, 'Trop de tentatives. Patientez quelques secondes puis réessayez.'],
    [{ kind: 'not-found' }, "Ce match n'existe plus."],
    [
      { kind: 'technical', failure: { kind: 'network' } },
      'Impossible de joindre le serveur. Réessayez.',
    ],
    [
      { kind: 'technical', failure: { kind: 'unexpected' } },
      'Une erreur inattendue est survenue. Réessayez.',
    ],
  ] as const)('describes %o', (failure, message) => {
    expect(describeSubmitScoreFailure(failure)).toBe(message);
  });
});
