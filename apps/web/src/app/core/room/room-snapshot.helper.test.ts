import { describe, expect, it } from 'vitest';
import {
  buildQueueEntry,
  buildRoomMatch,
  buildRoomTable,
  buildRoomView,
} from './room-fixture.test-support';
import {
  buildPlayerNameIndex,
  countOccupiedTables,
  findNewPendingMatchIds,
  findRoomMatch,
  listLiveMatches,
} from './room-snapshot.helper';

const LIVE = buildRoomMatch({ matchId: 'live', tableNumber: 1 });
const REVIEW = buildRoomMatch({ matchId: 'review', status: 'A_VALIDER', tableNumber: 2 });
const DONE = buildRoomMatch({ matchId: 'done', status: 'TERMINE', tableNumber: null });

const ROOM = buildRoomView({
  tables: [buildRoomTable(1, LIVE), buildRoomTable(2, REVIEW), buildRoomTable(3)],
  pendingValidation: [REVIEW],
  recentResults: [DONE],
  queue: [
    buildQueueEntry({
      matchId: 'queued',
      player1: { id: 'p8', displayName: 'Léa Fontaine' },
      player2: { id: 'p9', displayName: 'Manon Petit' },
    }),
  ],
});

describe('findRoomMatch', () => {
  it('finds a match on a table, to validate or finished', () => {
    expect(findRoomMatch(ROOM, 'live')).toBe(LIVE);
    expect(findRoomMatch(ROOM, 'review')).toBe(REVIEW);
    expect(findRoomMatch(ROOM, 'done')).toBe(DONE);
  });

  it('finds nothing for a match of the queue or an unknown match', () => {
    expect(findRoomMatch(ROOM, 'queued')).toBeNull();
    expect(findRoomMatch(ROOM, 'ghost')).toBeNull();
  });
});

describe('table counts', () => {
  it('counts the occupied tables', () => {
    expect(countOccupiedTables(ROOM.tables)).toBe(2);
  });

  it('lists only the matches in progress', () => {
    expect(listLiveMatches(ROOM.tables)).toEqual([LIVE]);
  });
});

describe('findNewPendingMatchIds', () => {
  const next = buildRoomView({
    pendingValidation: [REVIEW, buildRoomMatch({ matchId: 'newcomer', status: 'A_VALIDER' })],
  });

  it('reports no arrival at the first load', () => {
    expect(findNewPendingMatchIds(null, next).size).toBe(0);
  });

  it('reports the matches that were not waiting before', () => {
    const previous = buildRoomView({ pendingValidation: [REVIEW] });

    expect([...findNewPendingMatchIds(previous, next)]).toEqual(['newcomer']);
  });
});

describe('buildPlayerNameIndex', () => {
  it('indexes the players of the tables, results and queue', () => {
    const names = buildPlayerNameIndex(ROOM);

    expect(names.get('p1')).toBe('Lucas Martin');
    expect(names.get('p2')).toBe('Hugo Bernard');
    expect(names.get('p8')).toBe('Léa Fontaine');
    expect(names.size).toBe(4);
  });
});
