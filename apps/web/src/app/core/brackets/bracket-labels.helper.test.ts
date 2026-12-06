import { describe, expect, it } from 'vitest';
import type { ApiFailure } from '../api/api-failure';
import { UNEXPECTED_FAILURE_MESSAGE, NETWORK_FAILURE_MESSAGE } from '../api/api-failure.helper';
import {
  describeBracketFailure,
  describeBracketFormat,
  describeBracketRules,
  describePoolPhase,
  describeRegisteredPlayerCount,
  hasPools,
} from './bracket-labels.helper';

function apiFailure(code: string, violations: string[] = []): ApiFailure {
  return { kind: 'api', code, violations };
}

describe('bracket descriptions', () => {
  it('names each format in French', () => {
    expect(describeBracketFormat('POULES_PUIS_TABLEAU')).toBe('Poules puis tableau');
    expect(describeBracketFormat('TABLEAU_DIRECT')).toBe('Tableau direct');
    expect(describeBracketFormat('POULE_UNIQUE')).toBe('Poule unique');
  });

  it('summarises the rules of a match', () => {
    expect(describeBracketRules({ setsToWin: 3, pointsPerSet: 11 })).toBe(
      '3 manches gagnantes · 11 points',
    );
    expect(describeBracketRules({ setsToWin: 1, pointsPerSet: 21 })).toBe(
      '1 manche gagnante · 21 points',
    );
  });

  it('summarises the pool settings', () => {
    const settings = {
      poolSize: 4,
      qualifiersPerPool: 2,
      hasConsolation: true,
      hasMainFullRanking: false,
      hasConsolationFullRanking: false,
    };

    expect(describePoolPhase(settings)).toBe('Poules de 4 · 2 qualifiés par poule · Consolante');
    expect(describePoolPhase({ ...settings, qualifiersPerPool: 1, hasConsolation: false })).toBe(
      'Poules de 4 · 1 qualifié par poule',
    );
  });

  it('counts registered players', () => {
    expect(describeRegisteredPlayerCount(0)).toBe('0 inscrit');
    expect(describeRegisteredPlayerCount(12)).toBe('12 inscrits');
  });

  it('knows which formats have pools', () => {
    expect(hasPools('POULES_PUIS_TABLEAU')).toBe(true);
    expect(hasPools('POULE_UNIQUE')).toBe(true);
    expect(hasPools('TABLEAU_DIRECT')).toBe(false);
  });
});

describe('describeBracketFailure', () => {
  it('explains a bracket that can no longer be edited', () => {
    expect(describeBracketFailure(apiFailure('BRACKET_NOT_EDITABLE'))).toContain('démarré');
  });

  it('explains the reason a pool generation is refused', () => {
    expect(
      describeBracketFailure(apiFailure('POOLS_NOT_GENERATABLE', ['NOT_ENOUGH_PLAYERS'])),
    ).toBe('Pas assez de joueurs présents pour former des poules.');
    expect(
      describeBracketFailure(apiFailure('POOLS_NOT_GENERATABLE', ['NO_VALID_POOL_DISTRIBUTION'])),
    ).toContain('3 ou 4 joueurs');
    expect(
      describeBracketFailure(apiFailure('POOLS_NOT_GENERATABLE', ['FORMAT_HAS_NO_POOLS'])),
    ).toBe('Ce format ne comporte pas de poules.');
  });

  it('explains the reason a player move is refused', () => {
    expect(
      describeBracketFailure(apiFailure('POOL_MOVE_REJECTED', ['SOURCE_POOL_TOO_SMALL'])),
    ).toBe('Une poule doit garder au moins 2 joueurs.');
    expect(
      describeBracketFailure(apiFailure('POOL_MOVE_REJECTED', ['PLAYER_NOT_FOUND'])),
    ).toContain('ne figure plus');
  });

  it('uses the generic message for an unknown reason or code', () => {
    expect(describeBracketFailure(apiFailure('POOL_MOVE_REJECTED', ['AUTRE']))).toBe(
      UNEXPECTED_FAILURE_MESSAGE,
    );
    expect(describeBracketFailure(apiFailure('POOL_MOVE_REJECTED'))).toBe(
      UNEXPECTED_FAILURE_MESSAGE,
    );
    expect(describeBracketFailure(apiFailure('AUTRE'))).toBe(UNEXPECTED_FAILURE_MESSAGE);
    expect(describeBracketFailure({ kind: 'network' })).toBe(NETWORK_FAILURE_MESSAGE);
  });

  it('knows the name and start refusals', () => {
    expect(describeBracketFailure(apiFailure('BRACKET_NAME_ALREADY_USED'))).toBe(
      'Un tableau porte déjà ce nom.',
    );
    expect(describeBracketFailure(apiFailure('POOLS_NOT_GENERATED'))).toContain('Générez');
  });
});
