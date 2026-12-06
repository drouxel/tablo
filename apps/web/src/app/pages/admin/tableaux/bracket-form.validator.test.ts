import type { Bracket } from '@tablo/contracts';
import { describe, expect, it } from 'vitest';
import {
  buildBracketFormValues,
  buildBracketRequest,
  buildInitialBracketFormValues,
  clampQualifiersPerPool,
  listQualifierOptions,
  mapBracketViolations,
  validateBracketForm,
} from './bracket-form.validator';

const VALID_VALUES = { ...buildInitialBracketFormValues(), name: 'Seniors M' };

function buildBracket(overrides: Partial<Bracket>): Bracket {
  return {
    id: '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1b01',
    name: 'Dames',
    format: 'TABLEAU_DIRECT',
    setsToWin: 2,
    pointsPerSet: 15,
    exclusiveGroup: 'Féminin',
    poolPhase: null,
    status: 'BROUILLON',
    registeredPlayerCount: 0,
    ...overrides,
  };
}

describe('buildInitialBracketFormValues', () => {
  it('proposes poules puis tableau, 3 manches gagnantes de 11 points', () => {
    expect(buildInitialBracketFormValues()).toMatchObject({
      format: 'POULES_PUIS_TABLEAU',
      setsToWin: '3',
      pointsPerSet: '11',
      poolSize: '4',
      qualifiersPerPool: '2',
      hasConsolation: false,
    });
  });
});

describe('buildBracketFormValues', () => {
  it('reads a bracket without pools', () => {
    expect(buildBracketFormValues(buildBracket({}))).toMatchObject({
      name: 'Dames',
      format: 'TABLEAU_DIRECT',
      setsToWin: '2',
      pointsPerSet: '15',
      exclusiveGroup: 'Féminin',
      poolSize: '4',
    });
  });

  it('reads the pool settings of a bracket', () => {
    const poolPhase = {
      poolSize: 3,
      qualifiersPerPool: 1,
      hasConsolation: true,
      hasMainFullRanking: true,
      hasConsolationFullRanking: false,
    };

    expect(
      buildBracketFormValues(
        buildBracket({ format: 'POULES_PUIS_TABLEAU', exclusiveGroup: null, poolPhase }),
      ),
    ).toMatchObject({
      exclusiveGroup: '',
      poolSize: '3',
      qualifiersPerPool: '1',
      hasConsolation: true,
      hasMainFullRanking: true,
    });
  });
});

describe('qualifier options', () => {
  it('goes from 1 to the pool size minus one', () => {
    expect(listQualifierOptions('4')).toEqual([1, 2, 3]);
    expect(listQualifierOptions('3')).toEqual([1, 2]);
    expect(listQualifierOptions('abc')).toEqual([]);
  });

  it('lowers a qualifier count that the pool size no longer allows', () => {
    expect(clampQualifiersPerPool('3', '3')).toBe('2');
    expect(clampQualifiersPerPool('2', '4')).toBe('2');
    expect(clampQualifiersPerPool('2', 'abc')).toBe('2');
  });
});

describe('buildBracketRequest', () => {
  it('sends the pool settings of the poules puis tableau format', () => {
    expect(buildBracketRequest({ ...VALID_VALUES, name: '  Seniors M ' }, false)).toEqual({
      name: 'Seniors M',
      format: 'POULES_PUIS_TABLEAU',
      setsToWin: 3,
      pointsPerSet: 11,
      exclusiveGroup: null,
      poolPhase: {
        poolSize: 4,
        qualifiersPerPool: 2,
        hasConsolation: false,
        hasMainFullRanking: false,
        hasConsolationFullRanking: false,
      },
    });
  });

  it('sends no pool settings for the other formats', () => {
    expect(
      buildBracketRequest({ ...VALID_VALUES, format: 'POULE_UNIQUE' }, false).poolPhase,
    ).toBeNull();
  });

  it('drops the full ranking of a consolation that is unchecked', () => {
    const request = buildBracketRequest(
      { ...VALID_VALUES, hasConsolation: false, hasConsolationFullRanking: true },
      false,
    );

    expect(request.poolPhase?.hasConsolationFullRanking).toBe(false);
  });

  it('keeps the exclusive group only when the policy uses groups', () => {
    const values = { ...VALID_VALUES, exclusiveGroup: ' Féminin ' };

    expect(buildBracketRequest(values, true).exclusiveGroup).toBe('Féminin');
    expect(buildBracketRequest(values, false).exclusiveGroup).toBeNull();
    expect(
      buildBracketRequest({ ...values, exclusiveGroup: '  ' }, true).exclusiveGroup,
    ).toBeNull();
  });

  it('turns an unreadable number into NaN', () => {
    expect(buildBracketRequest({ ...VALID_VALUES, setsToWin: '' }, false).setsToWin).toBeNaN();
  });
});

describe('validateBracketForm', () => {
  it('accepts the default configuration once named', () => {
    expect(validateBracketForm(VALID_VALUES, false)).toEqual({});
  });

  it('requires a name', () => {
    expect(validateBracketForm({ ...VALID_VALUES, name: ' ' }, false)).toEqual({
      name: 'NAME_REQUIRED',
    });
  });

  it('rejects values outside the options', () => {
    expect(
      validateBracketForm({ ...VALID_VALUES, setsToWin: '5', pointsPerSet: '12' }, false),
    ).toEqual({ setsToWin: 'SETS_TO_WIN_INVALID', pointsPerSet: 'POINTS_PER_SET_INVALID' });
  });

  it('rejects a qualifier count that fills the pool', () => {
    expect(
      validateBracketForm({ ...VALID_VALUES, poolSize: '3', qualifiersPerPool: '3' }, false),
    ).toEqual({ qualifiersPerPool: 'QUALIFIERS_PER_POOL_INVALID' });
  });

  it('rejects an exclusive group that is too long', () => {
    expect(validateBracketForm({ ...VALID_VALUES, exclusiveGroup: 'x'.repeat(41) }, true)).toEqual({
      exclusiveGroup: 'EXCLUSIVE_GROUP_INVALID',
    });
  });
});

describe('mapBracketViolations', () => {
  it('maps each violation on its field and keeps the first one', () => {
    expect(
      mapBracketViolations([
        'NAME_TOO_LONG',
        'NAME_REQUIRED',
        'POOL_SETTINGS_REQUIRED',
        'CONSOLATION_FULL_RANKING_REQUIRES_CONSOLATION',
      ]),
    ).toEqual({
      fieldErrors: {
        name: 'NAME_TOO_LONG',
        format: 'POOL_SETTINGS_REQUIRED',
        hasConsolationFullRanking: 'CONSOLATION_FULL_RANKING_REQUIRES_CONSOLATION',
      },
      hasUnmappedViolation: false,
    });
  });

  it('flags an unknown violation', () => {
    expect(mapBracketViolations(['AUTRE']).hasUnmappedViolation).toBe(true);
  });
});
