import { describe, expect, it } from 'vitest';
import {
  activeTableMatchResponseSchema,
  buildActiveTableMatchPath,
  buildAdminMatchActionPath,
  buildAdminRoomPath,
  buildSubmitScorePath,
  correctMatchRequestSchema,
  publicMatchViewSchema,
  roomViewSchema,
  submitScoreRequestSchema,
  validateMatchRequestSchema,
} from './matches';
import { buildAdminEventsPath, scoreSubmittedEventDataSchema } from './realtime-events';

const ID = '0192f3a4-7b1c-7d2e-8f3a-5c6d7e8f9a0b';
const OTHER_ID = '0192f3a4-7b1c-7d2e-8f3a-5c6d7e8f9a0c';
const player = (id: string, displayName: string) => ({ id, displayName });

describe('match paths', () => {
  it('builds public and admin routes under the tournament', () => {
    expect(buildActiveTableMatchPath(ID, 4)).toBe(`/api/t/${ID}/tables/4/active-match`);
    expect(buildSubmitScorePath(ID, OTHER_ID)).toBe(
      `/api/t/${ID}/matches/${OTHER_ID}/submit-score`,
    );
    expect(buildAdminRoomPath(ID)).toBe(`/api/t/${ID}/admin/room`);
    expect(buildAdminMatchActionPath(ID, OTHER_ID, 'reject-score')).toBe(
      `/api/t/${ID}/admin/matches/${OTHER_ID}/reject-score`,
    );
    expect(buildAdminEventsPath(ID)).toBe(`/api/t/${ID}/events/admin`);
  });
});

describe('score requests', () => {
  it('accepts a list of sets and rejects a malformed one', () => {
    expect(
      submitScoreRequestSchema.safeParse({ sets: [{ player1Points: 11, player2Points: 8 }] })
        .success,
    ).toBe(true);
    expect(submitScoreRequestSchema.safeParse({ sets: [{ player1Points: 11 }] }).success).toBe(
      false,
    );
    expect(correctMatchRequestSchema.safeParse({}).success).toBe(false);
  });

  it('lets the validation request carry no sets', () => {
    expect(validateMatchRequestSchema.safeParse({}).success).toBe(true);
    expect(
      validateMatchRequestSchema.safeParse({ sets: [{ player1Points: 11, player2Points: 9 }] })
        .success,
    ).toBe(true);
  });
});

describe('views', () => {
  const publicView = {
    matchId: ID,
    bracketName: 'Seniors M',
    phaseLabel: 'Poule B',
    tableNumber: 3,
    status: 'EN_COURS',
    setsToWin: 3,
    pointsPerSet: 11,
    player1: player(ID, 'Lucas Martin'),
    player2: player(OTHER_ID, 'Théo Gauthier'),
    sets: null,
    winnerId: null,
    isScoreEntryEnabled: true,
  };

  it('accepts the public view of a match and of an empty table', () => {
    expect(publicMatchViewSchema.safeParse(publicView).success).toBe(true);
    expect(
      activeTableMatchResponseSchema.safeParse({ tableNumber: 3, match: publicView }).success,
    ).toBe(true);
    expect(activeTableMatchResponseSchema.safeParse({ tableNumber: 3, match: null }).success).toBe(
      true,
    );
  });

  it('accepts a room view with its lists', () => {
    const roomMatch = {
      matchId: ID,
      bracketId: OTHER_ID,
      bracketName: 'Seniors M',
      poolName: 'Poule A',
      position: 1,
      status: 'A_VALIDER',
      tableNumber: 3,
      setsToWin: 3,
      pointsPerSet: 11,
      player1: player(ID, 'Lucas Martin'),
      player2: player(OTHER_ID, 'Théo Gauthier'),
      sets: [{ player1Points: 11, player2Points: 8 }],
      startedAt: '2026-11-28T10:00:00.000Z',
      submittedAt: '2026-11-28T10:20:00.000Z',
      finishedAt: null,
      winnerId: null,
      forfeitedPlayerId: null,
    };
    const room = {
      tables: [{ number: 3, status: 'OCCUPEE', match: roomMatch }],
      queue: [],
      pendingValidation: [roomMatch],
      recentResults: [],
      playedMatchCount: 0,
      totalMatchCount: 6,
    };

    expect(roomViewSchema.safeParse(room).success).toBe(true);
    expect(roomViewSchema.safeParse({ ...room, queue: 'none' }).success).toBe(false);
  });

  it('accepts the score submitted event data', () => {
    expect(scoreSubmittedEventDataSchema.safeParse({ matchId: ID, tableNumber: 4 }).success).toBe(
      true,
    );
  });
});
