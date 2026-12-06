import type { Player } from '@tablo/contracts';
import { describe, expect, it } from 'vitest';
import {
  countPlayersByStatus,
  filterPlayers,
  formatAbbreviatedPlayerName,
  formatPlayerName,
  sortPlayersByName,
} from './player-display.helper';

function buildPlayer(overrides: Partial<Player>): Player {
  return {
    id: '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a01',
    firstName: 'Léa',
    lastName: 'Fontaine',
    rating: 0,
    globalStatus: 'PRESENT',
    bracketIds: [],
    ...overrides,
  };
}

const LEA = buildPlayer({ firstName: 'Léa', lastName: 'Fontaine' });
const THEO = buildPlayer({ firstName: 'Théo', lastName: 'Gauthier', globalStatus: 'ABSENT' });
const NATHAN = buildPlayer({ firstName: 'Nathan', lastName: 'Colin', globalStatus: 'FORFAIT' });

describe('player names', () => {
  it('writes the first name before the last name', () => {
    expect(formatPlayerName(LEA)).toBe('Léa Fontaine');
  });

  it('abbreviates the first name to its capitalised initial', () => {
    expect(
      formatAbbreviatedPlayerName(buildPlayer({ firstName: 'thomas', lastName: 'Fourier' })),
    ).toBe('T. Fourier');
  });

  it('keeps the last name alone when there is no first name', () => {
    expect(formatAbbreviatedPlayerName(buildPlayer({ firstName: ' ', lastName: 'Roux' }))).toBe(
      'Roux',
    );
  });
});

describe('sortPlayersByName', () => {
  it('sorts by last name then first name ignoring accents and case', () => {
    const sorted = sortPlayersByName([
      THEO,
      buildPlayer({ firstName: 'Zoé', lastName: 'colin' }),
      NATHAN,
      LEA,
    ]);

    expect(sorted.map(formatPlayerName)).toEqual([
      'Nathan Colin',
      'Zoé colin',
      'Léa Fontaine',
      'Théo Gauthier',
    ]);
  });

  it('does not change the original list', () => {
    const players = [THEO, LEA];

    sortPlayersByName(players);

    expect(players).toEqual([THEO, LEA]);
  });
});

describe('filterPlayers', () => {
  const players = [LEA, THEO, NATHAN];

  it('keeps everyone without criteria', () => {
    expect(filterPlayers(players, { searchText: '  ', status: 'ALL' })).toEqual(players);
  });

  it('searches the full name without accents, case or word order', () => {
    expect(filterPlayers(players, { searchText: 'LEA', status: 'ALL' })).toEqual([LEA]);
    expect(filterPlayers(players, { searchText: 'gauthier theo', status: 'ALL' })).toEqual([THEO]);
    expect(filterPlayers(players, { searchText: 'zzz', status: 'ALL' })).toEqual([]);
  });

  it('filters by status and combines it with the search', () => {
    expect(filterPlayers(players, { searchText: '', status: 'ABSENT' })).toEqual([THEO]);
    expect(filterPlayers(players, { searchText: 'lea', status: 'ABSENT' })).toEqual([]);
  });
});

describe('countPlayersByStatus', () => {
  it('counts each status', () => {
    expect(countPlayersByStatus([LEA, THEO, NATHAN, LEA])).toEqual({
      PRESENT: 2,
      ABSENT: 1,
      FORFAIT: 1,
    });
  });
});
