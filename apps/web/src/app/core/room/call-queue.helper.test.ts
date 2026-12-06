import { describe, expect, it } from 'vitest';
import {
  DEFAULT_QUEUE_VIEW,
  arrangeQueue,
  buildQueueRows,
  describeBusyPlayers,
  describeCallNextBlocker,
  findLowestFreeTableNumber,
  findNextCallableRow,
  listFreeTableNumbers,
  listQueueBrackets,
} from './call-queue.helper';
import { buildQueueEntry, buildRoomMatch, buildRoomTable } from './room-fixture.test-support';

const NOW = new Date('2026-11-28T15:00:00.000Z');

const FRESH = buildQueueEntry({ matchId: 'fresh', bracketId: 'b1', bracketName: 'Seniors M' });
const RECENT = buildQueueEntry({
  matchId: 'recent',
  bracketId: 'b2',
  bracketName: 'Dames',
  poolName: null,
  player1LastFinishedAt: '2026-11-28T14:58:00.000Z',
  player2LastFinishedAt: '2026-11-28T14:00:00.000Z',
});
const RESTED = buildQueueEntry({
  matchId: 'rested',
  bracketId: 'b1',
  bracketName: 'Seniors M',
  player1LastFinishedAt: '2026-11-28T13:00:00.000Z',
  player2LastFinishedAt: '2026-11-28T13:30:00.000Z',
});
const QUEUE = [RECENT, RESTED, FRESH];

describe('listQueueBrackets', () => {
  it('lists each bracket once in order of appearance', () => {
    expect(listQueueBrackets(QUEUE)).toEqual([
      { id: 'b2', name: 'Dames' },
      { id: 'b1', name: 'Seniors M' },
    ]);
  });
});

describe('arrangeQueue', () => {
  it('keeps the bracket order by default', () => {
    expect(arrangeQueue(QUEUE, DEFAULT_QUEUE_VIEW, NOW).map((entry) => entry.matchId)).toEqual([
      'recent',
      'rested',
      'fresh',
    ]);
  });

  it('filters by bracket', () => {
    const entries = arrangeQueue(QUEUE, { bracketId: 'b1', sortMode: 'BRACKET_ORDER' }, NOW);

    expect(entries.map((entry) => entry.matchId)).toEqual(['rested', 'fresh']);
  });

  it('puts the matches whose players rested longest first, a player who never played being rested', () => {
    const entries = arrangeQueue(QUEUE, { bracketId: null, sortMode: 'LONGEST_REST' }, NOW);

    expect(entries.map((entry) => entry.matchId)).toEqual(['fresh', 'rested', 'recent']);
  });
});

describe('buildQueueRows', () => {
  const lockedEntry = buildQueueEntry({
    matchId: 'locked',
    busyPlayers: [{ playerId: 'p1', tableNumber: 3 }],
    player2LastFinishedAt: '2026-11-28T14:48:00.000Z',
  });
  const [lockedRow, freeRow] = buildQueueRows([lockedEntry, FRESH], NOW);

  it('ranks the rows and writes names and origin', () => {
    expect(lockedRow).toMatchObject({
      rank: 1,
      title: 'Lucas Martin – Paul Bernard',
      origin: 'Poule F · Seniors M',
    });
    expect(freeRow?.rank).toBe(2);
  });

  it('gives the rest of each player', () => {
    expect(lockedRow?.restLines).toEqual([
      { playerName: 'Lucas', text: "n'a pas encore joué" },
      { playerName: 'Paul', text: 'repos 12 min' },
    ]);
  });

  it('locks a match with a busy player and names the table', () => {
    expect(lockedRow?.isLocked).toBe(true);
    expect(lockedRow?.busyLabels).toEqual(['Lucas Martin occupé (T03)']);
    expect(freeRow?.isLocked).toBe(false);
    expect(freeRow?.busyLabels).toEqual([]);
  });
});

describe('describeBusyPlayers', () => {
  it('names both players when both are busy and falls back for an unknown one', () => {
    const entry = buildQueueEntry({
      busyPlayers: [
        { playerId: 'p1', tableNumber: 3 },
        { playerId: 'p2', tableNumber: 12 },
        { playerId: 'ghost', tableNumber: 5 },
      ],
    });

    expect(describeBusyPlayers(entry)).toEqual([
      'Lucas Martin occupé (T03)',
      'Paul Bernard occupé (T12)',
      'Un joueur occupé (T05)',
    ]);
  });
});

describe('next match to call', () => {
  const tables = [
    buildRoomTable(1, buildRoomMatch()),
    buildRoomTable(2),
    buildRoomTable(4),
    buildRoomTable(3, buildRoomMatch({ matchId: 'm3', tableNumber: 3 })),
  ];
  const lockedEntry = buildQueueEntry({
    matchId: 'locked',
    busyPlayers: [{ playerId: 'p1', tableNumber: 1 }],
  });

  it('skips locked matches, keeping the order of the queue', () => {
    const rows = buildQueueRows([lockedEntry, FRESH, RESTED], NOW);

    expect(findNextCallableRow(rows)?.entry.matchId).toBe('fresh');
  });

  it('finds nothing when every match is locked or the queue is empty', () => {
    expect(findNextCallableRow(buildQueueRows([lockedEntry], NOW))).toBeNull();
    expect(findNextCallableRow([])).toBeNull();
  });

  it('lists the free tables in ascending order and finds the lowest', () => {
    expect(listFreeTableNumbers(tables)).toEqual([2, 4]);
    expect(findLowestFreeTableNumber(tables)).toBe(2);
    expect(findLowestFreeTableNumber([buildRoomTable(1, buildRoomMatch())])).toBeNull();
  });

  it('explains why the call is unavailable', () => {
    const busyTables = [buildRoomTable(1, buildRoomMatch())];

    expect(describeCallNextBlocker(busyTables, buildQueueRows([FRESH], NOW))).toBe(
      'Aucune table libre.',
    );
    expect(describeCallNextBlocker(tables, [])).toBe('Aucun match prêt à appeler.');
    expect(describeCallNextBlocker(tables, buildQueueRows([lockedEntry], NOW))).toBe(
      'Tous les matchs prêts ont un joueur déjà sur une table.',
    );
    expect(describeCallNextBlocker(tables, buildQueueRows([FRESH], NOW))).toBeNull();
  });
});
