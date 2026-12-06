import type { Player } from '@tablo/contracts';
import { describe, expect, it } from 'vitest';
import { buildPlayerRows } from './player-row.helper';

const PLAYER: Player = {
  id: 'p1',
  firstName: 'Léa',
  lastName: 'Fontaine',
  rating: 850,
  globalStatus: 'PRESENT',
  bracketIds: ['b2', 'b1', 'b9'],
};

describe('buildPlayerRows', () => {
  const bracketNames = new Map([
    ['b1', 'Dames'],
    ['b2', 'Seniors M'],
  ]);

  it('names the player, the status and the registered brackets', () => {
    const [row] = buildPlayerRows([PLAYER], bracketNames);

    expect(row).toMatchObject({
      id: 'p1',
      name: 'Léa Fontaine',
      rating: 850,
      bracketNames: ['Seniors M', 'Dames'],
      canChangeStatus: true,
    });
    expect(row?.status.label).toBe('Présent');
  });

  it('locks the status of a player who forfeited', () => {
    const [row] = buildPlayerRows([{ ...PLAYER, globalStatus: 'FORFAIT' }], bracketNames);

    expect(row?.canChangeStatus).toBe(false);
    expect(row?.status.label).toBe('Forfait');
  });
});
