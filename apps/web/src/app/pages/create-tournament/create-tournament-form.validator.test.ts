import { describe, expect, it } from 'vitest';
import {
  type CreateTournamentFormValues,
  buildCreateTournamentRequest,
  buildInitialFormValues,
  mapViolationsToFieldErrors,
  validateCreateTournamentForm,
} from './create-tournament-form.validator';

function createValues(overrides: Partial<CreateTournamentFormValues> = {}) {
  return {
    ...buildInitialFormValues('2026-11-28'),
    name: 'Open de Printemps',
    pin: '2468',
    pinConfirmation: '2468',
    ...overrides,
  };
}

describe('buildInitialFormValues', () => {
  it('defaults to today, twelve tables and unlimited brackets', () => {
    expect(buildInitialFormValues('2026-11-28')).toMatchObject({
      date: '2026-11-28',
      tableCount: '12',
      policyKind: 'UNLIMITED',
      scoreEntryMode: 'QR_CODE',
      pin: '',
    });
  });
});

describe('validateCreateTournamentForm', () => {
  it('accepts a complete form', () => {
    expect(validateCreateTournamentForm(createValues(), false)).toEqual({});
  });

  it('reports one error per invalid field with the domain violation code', () => {
    const errors = validateCreateTournamentForm(
      createValues({ name: '  ', date: '2026-02-30', tableCount: '65', pin: '12' }),
      false,
    );

    expect(errors).toEqual({
      name: 'NAME_REQUIRED',
      date: 'DATE_INVALID',
      tableCount: 'TABLE_COUNT_OUT_OF_RANGE',
      pin: 'PIN_TOO_SHORT',
    });
  });

  it('rejects an unreadable table count', () => {
    expect(validateCreateTournamentForm(createValues({ tableCount: '' }), false)).toEqual({
      tableCount: 'TABLE_COUNT_OUT_OF_RANGE',
    });
    expect(validateCreateTournamentForm(createValues({ tableCount: '1x' }), false)).toEqual({
      tableCount: 'TABLE_COUNT_OUT_OF_RANGE',
    });
  });

  it('checks the maximum of brackets only for the MAX_N policy', () => {
    const invalidMaximum = { maximumBracketsPerPlayer: '0' };

    expect(validateCreateTournamentForm(createValues(invalidMaximum), false)).toEqual({});
    expect(
      validateCreateTournamentForm(createValues({ ...invalidMaximum, policyKind: 'MAX_N' }), false),
    ).toEqual({ maximumBracketsPerPlayer: 'MAXIMUM_BRACKETS_PER_PLAYER_INVALID' });
  });

  it('requires the confirmation to match the PIN', () => {
    expect(validateCreateTournamentForm(createValues({ pinConfirmation: '1357' }), false)).toEqual({
      pinConfirmation: 'PIN_CONFIRMATION_MISMATCH',
    });
  });

  it('does not ask for a confirmation while the PIN itself is invalid', () => {
    expect(
      validateCreateTournamentForm(createValues({ pin: '1', pinConfirmation: '2' }), false),
    ).toEqual({ pin: 'PIN_TOO_SHORT' });
  });

  it('requires the creation key only when the instance asks for it', () => {
    expect(validateCreateTournamentForm(createValues({ creationKey: ' ' }), false)).toEqual({});
    expect(validateCreateTournamentForm(createValues({ creationKey: ' ' }), true)).toEqual({
      creationKey: 'CREATION_KEY_REQUIRED',
    });
    expect(validateCreateTournamentForm(createValues({ creationKey: 'key' }), true)).toEqual({});
  });
});

describe('mapViolationsToFieldErrors', () => {
  it('maps every known violation code to its field', () => {
    const { fieldErrors, hasUnmappedViolation } = mapViolationsToFieldErrors([
      'NAME_TOO_LONG',
      'DATE_INVALID',
      'TABLE_COUNT_OUT_OF_RANGE',
      'MAXIMUM_BRACKETS_PER_PLAYER_INVALID',
      'PIN_TOO_LONG',
    ]);

    expect(fieldErrors).toEqual({
      name: 'NAME_TOO_LONG',
      date: 'DATE_INVALID',
      tableCount: 'TABLE_COUNT_OUT_OF_RANGE',
      maximumBracketsPerPlayer: 'MAXIMUM_BRACKETS_PER_PLAYER_INVALID',
      pin: 'PIN_TOO_LONG',
    });
    expect(hasUnmappedViolation).toBe(false);
  });

  it('keeps the first violation of a field and flags unknown codes', () => {
    const { fieldErrors, hasUnmappedViolation } = mapViolationsToFieldErrors([
      'NAME_REQUIRED',
      'NAME_TOO_LONG',
      'SOMETHING_NEW',
    ]);

    expect(fieldErrors).toEqual({ name: 'NAME_REQUIRED' });
    expect(hasUnmappedViolation).toBe(true);
  });
});

describe('buildCreateTournamentRequest', () => {
  it('builds the API request from the typed values', () => {
    expect(buildCreateTournamentRequest(createValues())).toEqual({
      name: 'Open de Printemps',
      date: '2026-11-28',
      tableCount: 12,
      multiBracketPolicy: { kind: 'UNLIMITED' },
      scoreEntryMode: 'QR_CODE',
      pin: '2468',
    });
  });

  it('includes the maximum of brackets for the MAX_N policy', () => {
    const request = buildCreateTournamentRequest(
      createValues({
        policyKind: 'MAX_N',
        maximumBracketsPerPlayer: '3',
        scoreEntryMode: 'HYBRID',
      }),
    );

    expect(request.multiBracketPolicy).toEqual({ kind: 'MAX_N', maximumBracketsPerPlayer: 3 });
    expect(request.scoreEntryMode).toBe('HYBRID');
  });
});
