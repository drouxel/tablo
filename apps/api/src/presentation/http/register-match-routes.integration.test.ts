import {
  CREATE_TOURNAMENT_PATH,
  activeTableMatchResponseSchema,
  buildActiveTableMatchPath,
  buildAdminBracketsPath,
  buildAdminGeneratePoolsPath,
  buildAdminMatchActionPath,
  buildAdminPlayerStatusPath,
  buildAdminPlayersImportPath,
  buildAdminRoomPath,
  buildAdminStartBracketPath,
  buildLiveViewPath,
  liveViewSchema,
  buildPublicMatchPath,
  buildSubmitScorePath,
  bracketDetailSchema,
  bracketSchema,
  createTournamentResponseSchema,
  publicMatchViewSchema,
  roomMatchSchema,
  roomViewSchema,
  type MatchAdminAction,
} from '@tablo/contracts';
import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
import { rowsOfCsv } from '../../../test-support/import-rows';
import { createTestServer, type TestServer } from '../../../test-support/create-test-server';

const PLAYER_1_WINS = [
  { player1Points: 11, player2Points: 8 },
  { player1Points: 11, player2Points: 6 },
];
const PLAYER_2_WINS = [
  { player1Points: 4, player2Points: 11 },
  { player1Points: 6, player2Points: 11 },
];

interface Session {
  readonly server: FastifyInstance;
  readonly tournamentId: string;
  readonly headers: { authorization: string };
  readonly matchIds: string[];
  readonly matches: { id: string; player1Id: string | null; player2Id: string | null }[];
}

describe('match routes', () => {
  let testServer: TestServer | undefined;

  afterEach(async () => {
    await testServer?.server.close();
    await testServer?.dependencies.database.destroy();
    testServer = undefined;
  });

  async function openSession(scoreEntryMode = 'QR_CODE'): Promise<Session> {
    testServer = await createTestServer();
    const { server } = testServer;
    const created = createTournamentResponseSchema.parse(
      (
        await server.inject({
          method: 'POST',
          url: CREATE_TOURNAMENT_PATH,
          payload: {
            name: 'Open',
            date: '2026-11-28',
            tableCount: 2,
            multiBracketPolicy: { kind: 'UNLIMITED' },
            scoreEntryMode,
            pin: '2468',
          },
        })
      ).json(),
    );
    const headers = { authorization: `Bearer ${created.accessToken}` };
    const bracket = bracketSchema.parse(
      (
        await server.inject({
          method: 'POST',
          url: buildAdminBracketsPath(created.tournamentId),
          headers,
          payload: {
            name: 'Seniors M',
            format: 'POULES_PUIS_TABLEAU',
            setsToWin: 2,
            pointsPerSet: 11,
            exclusiveGroup: null,
            poolPhase: {
              poolSize: 3,
              qualifiersPerPool: 2,
              hasConsolation: false,
              hasMainFullRanking: false,
              hasConsolationFullRanking: false,
            },
          },
        })
      ).json(),
    );
    await server.inject({
      method: 'POST',
      url: buildAdminPlayersImportPath(created.tournamentId),
      headers,
      payload: {
        rows: rowsOfCsv(
          [
            'Nom1;Prenom1;1000;Seniors M',
            'Nom2;Prenom2;900;Seniors M',
            'Nom3;Prenom3;800;Seniors M',
          ].join('\n'),
        ),
        shouldForcePolicyConflicts: false,
      },
    });
    await server.inject({
      method: 'POST',
      url: buildAdminGeneratePoolsPath(created.tournamentId, bracket.id),
      headers,
    });
    const started = bracketDetailSchema.parse(
      (
        await server.inject({
          method: 'POST',
          url: buildAdminStartBracketPath(created.tournamentId, bracket.id),
          headers,
        })
      ).json(),
    );
    return {
      server,
      tournamentId: created.tournamentId,
      headers,
      matchIds: started.matches.map((match) => match.id),
      matches: started.matches,
    };
  }

  function adminAction(
    session: Session,
    matchId: string,
    action: MatchAdminAction,
    payload?: object,
  ) {
    return session.server.inject({
      method: 'POST',
      url: buildAdminMatchActionPath(session.tournamentId, matchId, action),
      headers: session.headers,
      ...(payload === undefined ? {} : { payload }),
    });
  }

  function submitScore(session: Session, matchId: string, sets: object[]) {
    return session.server.inject({
      method: 'POST',
      url: buildSubmitScorePath(session.tournamentId, matchId),
      payload: { sets },
    });
  }

  async function readRoom(session: Session) {
    const response = await session.server.inject({
      method: 'GET',
      url: buildAdminRoomPath(session.tournamentId),
      headers: session.headers,
    });
    return roomViewSchema.parse(response.json());
  }

  it('runs a match from the call to the validated result', async () => {
    const session = await openSession();
    const [matchId] = session.matchIds;

    const assigned = await adminAction(session, matchId!, 'assign', { tableNumber: 2 });
    const onTable = activeTableMatchResponseSchema.parse(
      (
        await session.server.inject({
          method: 'GET',
          url: buildActiveTableMatchPath(session.tournamentId, '2'),
        })
      ).json(),
    );
    const submitted = await submitScore(session, matchId!, PLAYER_1_WINS);
    const roomAfterSubmission = await readRoom(session);
    const validated = await adminAction(session, matchId!, 'validate');
    const roomAfterValidation = await readRoom(session);

    expect(assigned.statusCode).toBe(200);
    expect(roomMatchSchema.parse(assigned.json())).toMatchObject({
      status: 'EN_COURS',
      tableNumber: 2,
    });
    expect(onTable.match).toMatchObject({ matchId, status: 'EN_COURS' });
    expect(publicMatchViewSchema.parse(submitted.json())).toMatchObject({ status: 'A_VALIDER' });
    expect(roomAfterSubmission.pendingValidation.map((match) => match.matchId)).toEqual([matchId]);
    expect(roomAfterSubmission.tables[1]).toMatchObject({ number: 2, status: 'OCCUPEE' });
    expect(roomMatchSchema.parse(validated.json())).toMatchObject({
      status: 'TERMINE',
      tableNumber: null,
      winnerId: session.matches[0]!.player1Id,
    });
    expect(roomAfterValidation.recentResults).toHaveLength(1);
    expect(roomAfterValidation.tables[1]).toMatchObject({ status: 'LIBRE', match: null });
    expect(roomAfterValidation.playedMatchCount).toBe(1);
    const journal = await testServer!.dependencies.database
      .selectFrom('domain_events')
      .select('type')
      .execute();
    expect(journal.length).toBeGreaterThanOrEqual(3);
  });

  it('refuses a conflicting assignment without occupying the table', async () => {
    const session = await openSession();
    const [first, second] = session.matchIds;
    await adminAction(session, first!, 'assign', { tableNumber: 1 });

    const busy = await adminAction(session, second!, 'assign', { tableNumber: 2 });
    const occupied = await adminAction(session, session.matchIds[2]!, 'assign', { tableNumber: 1 });
    const unknownTable = await adminAction(session, second!, 'assign', { tableNumber: 9 });
    const alreadyCalled = await adminAction(session, first!, 'assign', { tableNumber: 2 });
    const room = await readRoom(session);

    expect(busy.statusCode).toBe(409);
    expect(busy.json()).toMatchObject({ error: 'PLAYER_BUSY', busyPlayers: [{ tableNumber: 1 }] });
    expect(occupied.json()).toEqual({ error: 'TABLE_NOT_FREE' });
    expect(unknownTable.statusCode).toBe(404);
    expect(unknownTable.json()).toEqual({ error: 'TABLE_NOT_FOUND' });
    expect(alreadyCalled.statusCode).toBe(409);
    expect(alreadyCalled.json()).toMatchObject({ error: 'INVALID_MATCH_STATE' });
    expect(room.tables[1]).toMatchObject({ status: 'LIBRE' });
  });

  it('moves a match between tables and cancels a call', async () => {
    const session = await openSession();
    const [matchId] = session.matchIds;
    await adminAction(session, matchId!, 'assign', { tableNumber: 1 });

    const moved = await adminAction(session, matchId!, 'move', { tableNumber: 2 });
    const cancelled = await adminAction(session, matchId!, 'unassign');
    const room = await readRoom(session);

    expect(roomMatchSchema.parse(moved.json()).tableNumber).toBe(2);
    expect(roomMatchSchema.parse(cancelled.json())).toMatchObject({
      status: 'PRET',
      tableNumber: null,
    });
    expect(room.tables.every((table) => table.status === 'LIBRE')).toBe(true);
  });

  it('rejects a submitted score, then lets the referee validate a corrected one', async () => {
    const session = await openSession();
    const [matchId] = session.matchIds;
    await adminAction(session, matchId!, 'assign', { tableNumber: 1 });
    await submitScore(session, matchId!, PLAYER_1_WINS);

    const rejected = await adminAction(session, matchId!, 'reject-score');
    await submitScore(session, matchId!, PLAYER_1_WINS);
    const validated = await adminAction(session, matchId!, 'validate', { sets: PLAYER_2_WINS });
    const corrected = await adminAction(session, matchId!, 'correct', { sets: PLAYER_1_WINS });

    expect(roomMatchSchema.parse(rejected.json())).toMatchObject({
      status: 'EN_COURS',
      sets: null,
    });
    expect(roomMatchSchema.parse(validated.json()).winnerId).toBe(session.matches[0]!.player2Id);
    expect(roomMatchSchema.parse(corrected.json()).winnerId).toBe(session.matches[0]!.player1Id);
  });

  it('declares the forfeit of a match on a table and frees it', async () => {
    const session = await openSession();
    const [matchId] = session.matchIds;
    await adminAction(session, matchId!, 'assign', { tableNumber: 1 });

    const forfeit = await adminAction(session, matchId!, 'forfeit', {
      forfeitedPlayerId: session.matches[0]!.player1Id,
    });

    expect(roomMatchSchema.parse(forfeit.json())).toMatchObject({
      status: 'TERMINE',
      forfeitedPlayerId: session.matches[0]!.player1Id,
    });
    expect((await readRoom(session)).tables[0]).toMatchObject({ status: 'LIBRE' });
  });

  it('frees the table of a match when its player is declared forfeit', async () => {
    const session = await openSession();
    const [matchId] = session.matchIds;
    await adminAction(session, matchId!, 'assign', { tableNumber: 1 });

    await session.server.inject({
      method: 'PUT',
      url: buildAdminPlayerStatusPath(session.tournamentId, session.matches[0]!.player1Id!),
      headers: session.headers,
      payload: { globalStatus: 'FORFAIT' },
    });

    const room = await readRoom(session);
    expect(room.tables[0]).toMatchObject({ status: 'LIBRE', match: null });
  });

  it('validates the score of public submissions and the state of the match', async () => {
    const session = await openSession();
    const [matchId, otherMatchId] = session.matchIds;
    await adminAction(session, matchId!, 'assign', { tableNumber: 1 });

    const invalidScore = await submitScore(session, matchId!, [
      { player1Points: 11, player2Points: 10 },
    ]);
    const malformed = await submitScore(session, matchId!, []);
    const notOnTable = await submitScore(session, otherMatchId!, PLAYER_1_WINS);
    const unknown = await submitScore(
      session,
      '0192f3a4-7b1c-7d2e-8f3a-5c6d7e8f9a0b',
      PLAYER_1_WINS,
    );

    expect(invalidScore.statusCode).toBe(400);
    expect(invalidScore.json()).toMatchObject({ error: 'INVALID_MATCH_SCORE' });
    expect(invalidScore.json<{ violations: string[] }>().violations).toContain(
      'INVALID_SET:1:TWO_POINT_LEAD_REQUIRED',
    );
    expect(malformed.statusCode).toBe(400);
    expect(notOnTable.statusCode).toBe(409);
    expect(unknown.statusCode).toBe(404);
    expect(unknown.json()).toEqual({ error: 'MATCH_NOT_FOUND' });
  });

  it('refuses score entry from the table when the tournament uses paper sheets', async () => {
    const session = await openSession('PAPER_SHEET');
    const [matchId] = session.matchIds;
    await adminAction(session, matchId!, 'assign', { tableNumber: 1 });

    const response = await submitScore(session, matchId!, PLAYER_1_WINS);

    expect(response.statusCode).toBe(403);
    expect(response.json()).toEqual({ error: 'SCORE_ENTRY_DISABLED' });
  });

  it('exposes any match publicly and rejects invalid table numbers', async () => {
    const session = await openSession();

    const match = await session.server.inject({
      method: 'GET',
      url: buildPublicMatchPath(session.tournamentId, session.matchIds[0]!),
    });
    const emptyTable = await session.server.inject({
      method: 'GET',
      url: buildActiveTableMatchPath(session.tournamentId, '1'),
    });
    const invalidTable = await session.server.inject({
      method: 'GET',
      url: buildActiveTableMatchPath(session.tournamentId, 'abc'),
    });
    const unknownTable = await session.server.inject({
      method: 'GET',
      url: buildActiveTableMatchPath(session.tournamentId, '9'),
    });

    expect(publicMatchViewSchema.parse(match.json()).status).toBe('PRET');
    expect(activeTableMatchResponseSchema.parse(emptyTable.json())).toEqual({
      tableNumber: 1,
      match: null,
    });
    expect(invalidTable.statusCode).toBe(400);
    expect(unknownTable.statusCode).toBe(404);
  });

  it('serves a public snapshot of the room with tables, pool standings and progress', async () => {
    const session = await openSession();
    const [matchId, otherMatchId] = session.matchIds;
    await adminAction(session, matchId!, 'assign', { tableNumber: 1 });
    await adminAction(session, matchId!, 'validate', { sets: PLAYER_1_WINS });
    await adminAction(session, otherMatchId!, 'assign', { tableNumber: 2 });

    const response = await session.server.inject({
      method: 'GET',
      url: buildLiveViewPath(session.tournamentId),
    });

    expect(response.statusCode).toBe(200);
    const view = liveViewSchema.parse(response.json());
    expect(view.tables).toHaveLength(2);
    expect(view.tables[0]).toMatchObject({ number: 1, status: 'LIBRE', match: null });
    expect(view.tables[1]).toMatchObject({
      number: 2,
      status: 'OCCUPEE',
      match: { matchId: otherMatchId, status: 'EN_COURS' },
    });
    expect(view.pools).toHaveLength(1);
    expect(view.pools[0]).toMatchObject({ name: 'Poule A', isComplete: false });
    expect(view.pools[0]!.standings[0]).toMatchObject({ rank: 1, matchPoints: 2, wins: 1 });
    expect(view.brackets).toMatchObject([
      { name: 'Seniors M', status: 'ACTIF', playedMatchCount: 1, totalMatchCount: 3 },
    ]);
  });

  it('rejects the live snapshot of an unknown tournament', async () => {
    const session = await openSession();

    const response = await session.server.inject({
      method: 'GET',
      url: buildLiveViewPath('0192f3a4-7b1c-7d2e-8f3a-5c6d7e8f9a0b'),
    });

    expect(response.statusCode).toBe(404);
    expect(session.tournamentId).not.toBe('0192f3a4-7b1c-7d2e-8f3a-5c6d7e8f9a0b');
  });

  it('answers 400 to a JSON content type without body', async () => {
    const session = await openSession();

    const response = await session.server.inject({
      method: 'POST',
      url: buildSubmitScorePath(session.tournamentId, session.matchIds[0]!),
      headers: { 'content-type': 'application/json' },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({ error: 'INVALID_REQUEST' });
  });

  it('keeps the room and the referee actions behind the referee token', async () => {
    const session = await openSession();

    const room = await session.server.inject({
      method: 'GET',
      url: buildAdminRoomPath(session.tournamentId),
    });
    const action = await session.server.inject({
      method: 'POST',
      url: buildAdminMatchActionPath(session.tournamentId, session.matchIds[0]!, 'validate'),
    });

    expect(room.statusCode).toBe(401);
    expect(action.statusCode).toBe(401);
  });
});
