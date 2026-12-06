import { describe, expect, it } from 'vitest';
import {
  buildSetNumbers,
  describeSheetBracket,
  formatSheetPlayerName,
  parseMatchIdsParam,
  selectSheetSources,
} from './match-sheet.helper';
import {
  buildQueueEntry,
  buildRoomMatch,
  buildRoomTable,
  buildRoomView,
} from './room-fixture.test-support';

describe('parseMatchIdsParam', () => {
  it('splits, trims and removes empty values and duplicates', () => {
    expect(parseMatchIdsParam(' a, b ,,a,c ')).toEqual(['a', 'b', 'c']);
  });

  it('returns nothing without a value', () => {
    expect(parseMatchIdsParam(undefined)).toEqual([]);
    expect(parseMatchIdsParam(null)).toEqual([]);
    expect(parseMatchIdsParam('')).toEqual([]);
  });

  it('caps the number of sheets', () => {
    const identifiers = Array.from({ length: 500 }, (_unused, index) => `m${index}`).join(',');

    expect(parseMatchIdsParam(identifiers)).toHaveLength(200);
  });
});

describe('formatSheetPlayerName', () => {
  it('writes the surname in capitals from the registered name', () => {
    expect(formatSheetPlayerName({ firstName: 'Lucas', lastName: 'Martin' }, 'ignored')).toBe(
      'Lucas MARTIN',
    );
    expect(formatSheetPlayerName({ firstName: 'Marie', lastName: 'Le Gall' }, 'x')).toBe(
      'Marie LE GALL',
    );
  });

  it('falls back to the display name, the first word being the first name', () => {
    expect(formatSheetPlayerName(null, 'Marie Le Gall')).toBe('Marie LE GALL');
    expect(formatSheetPlayerName(null, 'Cher')).toBe('Cher');
  });
});

describe('sheet layout helpers', () => {
  it('has 2 x setsToWin - 1 rows', () => {
    expect(buildSetNumbers(3)).toEqual([1, 2, 3, 4, 5]);
    expect(buildSetNumbers(2)).toEqual([1, 2, 3]);
    expect(buildSetNumbers(1)).toEqual([1]);
  });

  it('writes the bracket and its pool', () => {
    expect(describeSheetBracket('Seniors M', 'B')).toBe('Seniors M · Poule B');
    expect(describeSheetBracket('Seniors M', null)).toBe('Seniors M');
  });
});

describe('selectSheetSources', () => {
  const live = buildRoomMatch({ matchId: 'live', tableNumber: 4 });
  const review = buildRoomMatch({ matchId: 'review', status: 'A_VALIDER', tableNumber: 5 });
  const room = buildRoomView({
    tables: [buildRoomTable(4, live), buildRoomTable(5, review), buildRoomTable(6)],
    pendingValidation: [review],
    queue: [buildQueueEntry({ matchId: 'queued' })],
  });

  it('prints the matches in progress when none is requested', () => {
    const { sources, missingMatchIds } = selectSheetSources(room, []);

    expect(sources.map((source) => source.matchId)).toEqual(['live']);
    expect(sources[0]).toMatchObject({ tableNumber: 4, setsToWin: 3 });
    expect(missingMatchIds).toEqual([]);
  });

  it('finds the requested matches in the queue and on the tables, in the requested order', () => {
    const { sources } = selectSheetSources(room, ['queued', 'live', 'review']);

    expect(sources.map((source) => source.matchId)).toEqual(['queued', 'live', 'review']);
    expect(sources[0]).toMatchObject({ tableNumber: null, setsToWin: null });
  });

  it('reports the unknown matches', () => {
    const { sources, missingMatchIds } = selectSheetSources(room, ['live', 'ghost']);

    expect(sources).toHaveLength(1);
    expect(missingMatchIds).toEqual(['ghost']);
  });
});
