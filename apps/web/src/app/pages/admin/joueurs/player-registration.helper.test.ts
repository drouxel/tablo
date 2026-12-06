import type { Bracket, Player } from '@tablo/contracts';
import { describe, expect, it } from 'vitest';
import { buildRegistrationRows } from './player-registration.helper';

function buildBracket(id: string, name: string, status: Bracket['status']): Bracket {
  return {
    id,
    name,
    format: 'POULES_PUIS_TABLEAU',
    setsToWin: 3,
    pointsPerSet: 11,
    exclusiveGroup: null,
    poolPhase: null,
    status,
    registeredPlayerCount: 0,
  };
}

const PLAYER: Player = {
  id: 'p1',
  firstName: 'Léa',
  lastName: 'Fontaine',
  rating: 0,
  globalStatus: 'PRESENT',
  bracketIds: ['b2'],
};

describe('buildRegistrationRows', () => {
  it('flags the registered brackets and locks the started ones', () => {
    const rows = buildRegistrationRows(
      [buildBracket('b1', 'Dames', 'BROUILLON'), buildBracket('b2', 'Seniors M', 'ACTIF')],
      PLAYER,
    );

    expect(rows).toEqual([
      {
        bracketId: 'b1',
        name: 'Dames',
        formatLabel: 'Poules puis tableau',
        isRegistered: false,
        isLocked: false,
      },
      {
        bracketId: 'b2',
        name: 'Seniors M',
        formatLabel: 'Poules puis tableau',
        isRegistered: true,
        isLocked: true,
      },
    ]);
  });
});
