import type { QueueEntry, RoomMatch, RoomTable, RoomView } from '@tablo/contracts';

export function buildRoomMatch(overrides: Partial<RoomMatch> = {}): RoomMatch {
  return {
    matchId: 'm1',
    bracketId: 'b1',
    bracketName: 'Seniors M',
    poolName: 'B',
    position: 1,
    status: 'EN_COURS',
    tableNumber: 1,
    setsToWin: 3,
    pointsPerSet: 11,
    player1: { id: 'p1', displayName: 'Lucas Martin' },
    player2: { id: 'p2', displayName: 'Hugo Bernard' },
    sets: null,
    startedAt: '2026-11-28T14:41:00.000Z',
    submittedAt: null,
    finishedAt: null,
    winnerId: null,
    forfeitedPlayerId: null,
    ...overrides,
  };
}

export function buildQueueEntry(overrides: Partial<QueueEntry> = {}): QueueEntry {
  return {
    matchId: 'q1',
    bracketId: 'b1',
    bracketName: 'Seniors M',
    poolName: 'F',
    position: 1,
    player1: { id: 'p1', displayName: 'Lucas Martin' },
    player2: { id: 'p2', displayName: 'Paul Bernard' },
    busyPlayers: [],
    player1LastFinishedAt: null,
    player2LastFinishedAt: null,
    ...overrides,
  };
}

export function buildRoomTable(number: number, match: RoomMatch | null = null): RoomTable {
  return { number, status: match === null ? 'LIBRE' : 'OCCUPEE', match };
}

export function buildRoomView(overrides: Partial<RoomView> = {}): RoomView {
  return {
    tables: [buildRoomTable(1), buildRoomTable(2), buildRoomTable(3)],
    queue: [],
    pendingValidation: [],
    recentResults: [],
    playedMatchCount: 0,
    totalMatchCount: 0,
    ...overrides,
  };
}
