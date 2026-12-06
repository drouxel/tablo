import type { Player } from '@tablo/contracts';
import { describe, expect, it } from 'vitest';
import {
  buildInitialPlayerFormValues,
  buildPlayerRequest,
  mapPlayerViolations,
  validatePlayerForm,
} from './player-form.validator';

const VALID_VALUES = { firstName: 'Léa', lastName: 'Fontaine', rating: '1200' };

describe('buildInitialPlayerFormValues', () => {
  it('starts empty with the default level for a new player', () => {
    expect(buildInitialPlayerFormValues(null)).toEqual({
      firstName: '',
      lastName: '',
      rating: '0',
    });
  });

  it('starts with the values of the edited player', () => {
    const player: Player = {
      id: '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a01',
      firstName: 'Léa',
      lastName: 'Fontaine',
      rating: 850,
      globalStatus: 'PRESENT',
      bracketIds: [],
    };

    expect(buildInitialPlayerFormValues(player)).toEqual({
      firstName: 'Léa',
      lastName: 'Fontaine',
      rating: '850',
    });
  });
});

describe('buildPlayerRequest', () => {
  it('normalises the names and reads the level', () => {
    expect(
      buildPlayerRequest({ firstName: '  Léa  ', lastName: 'De   la Fontaine', rating: '12' }),
    ).toEqual({
      firstName: 'Léa',
      lastName: 'De la Fontaine',
      rating: 12,
    });
  });

  it('uses the default level when it is empty', () => {
    expect(buildPlayerRequest({ ...VALID_VALUES, rating: ' ' }).rating).toBe(0);
  });
});

describe('validatePlayerForm', () => {
  it('accepts a valid player', () => {
    expect(validatePlayerForm(VALID_VALUES)).toEqual({});
  });

  it('reports the missing names and an invalid level on their fields', () => {
    expect(validatePlayerForm({ firstName: ' ', lastName: '', rating: '1.5' })).toEqual({
      firstName: 'FIRST_NAME_REQUIRED',
      lastName: 'LAST_NAME_REQUIRED',
      rating: 'RATING_INVALID',
    });
    expect(validatePlayerForm({ ...VALID_VALUES, rating: '-3' })).toEqual({
      rating: 'RATING_INVALID',
    });
  });

  it('reports a name that is too long on the right field', () => {
    const longName = 'x'.repeat(81);

    expect(validatePlayerForm({ ...VALID_VALUES, firstName: longName })).toEqual({
      firstName: 'NAME_TOO_LONG',
    });
    expect(validatePlayerForm({ ...VALID_VALUES, lastName: longName })).toEqual({
      lastName: 'NAME_TOO_LONG',
    });
  });
});

describe('mapPlayerViolations', () => {
  it('maps the server violations on the fields', () => {
    expect(mapPlayerViolations(['LAST_NAME_REQUIRED', 'RATING_INVALID'], VALID_VALUES)).toEqual({
      fieldErrors: { lastName: 'LAST_NAME_REQUIRED', rating: 'RATING_INVALID' },
      hasUnmappedViolation: false,
    });
  });

  it('flags a violation the form does not know', () => {
    expect(mapPlayerViolations(['AUTRE'], VALID_VALUES)).toEqual({
      fieldErrors: {},
      hasUnmappedViolation: true,
    });
  });
});
