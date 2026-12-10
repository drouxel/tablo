import {
  CREATE_TOURNAMENT_PATH,
  buildAdminBracketPath,
  buildAdminBracketsPath,
  buildAdminGeneratePoolsPath,
  buildAdminMovePlayerPath,
  buildAdminPlayerPath,
  buildAdminPlayerRegistrationPath,
  buildAdminPlayerRegistrationsPath,
  buildAdminPlayerStatusPath,
  buildAdminPlayersImportPath,
  buildAdminPlayersPath,
  buildAdminStartBracketPath,
  bracketDetailSchema,
  bracketListResponseSchema,
  bracketSchema,
  changePlayerStatusResponseSchema,
  createTournamentResponseSchema,
  playerListResponseSchema,
  playerSchema,
} from '@tablo/contracts';
import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
import { rowsOfCsv } from '../../../test-support/import-rows';
import { createTestServer, type TestServer } from '../../../test-support/create-test-server';

const POOLS_THEN_BRACKET = {
  name: 'Seniors M',
  format: 'POULES_PUIS_TABLEAU',
  setsToWin: 3,
  pointsPerSet: 11,
  exclusiveGroup: null,
  poolPhase: {
    poolSize: 3,
    qualifiersPerPool: 2,
    hasConsolation: false,
    hasMainFullRanking: false,
    hasConsolationFullRanking: false,
  },
};

const TOURNAMENT_REQUEST = {
  name: 'Open',
  date: '2026-11-28',
  tableCount: 4,
  multiBracketPolicy: { kind: 'MAX_N', maximumBracketsPerPlayer: 2 },
  scoreEntryMode: 'QR_CODE',
  pin: '2468',
};

describe('competition routes', () => {
  let testServer: TestServer | undefined;

  afterEach(async () => {
    await testServer?.server.close();
    await testServer?.dependencies.database.destroy();
    testServer = undefined;
  });

  interface Session {
    readonly server: FastifyInstance;
    readonly tournamentId: string;
    readonly headers: { authorization: string };
  }

  async function openSession(): Promise<Session> {
    testServer ??= await createTestServer();
    return createSession(testServer.server);
  }

  async function createSession(server: FastifyInstance): Promise<Session> {
    const response = await server.inject({
      method: 'POST',
      url: CREATE_TOURNAMENT_PATH,
      payload: TOURNAMENT_REQUEST,
    });
    const created = createTournamentResponseSchema.parse(response.json());
    return {
      server,
      tournamentId: created.tournamentId,
      headers: { authorization: `Bearer ${created.accessToken}` },
    };
  }

  async function createBracket(session: Session, overrides: object = {}) {
    const response = await session.server.inject({
      method: 'POST',
      url: buildAdminBracketsPath(session.tournamentId),
      headers: session.headers,
      payload: { ...POOLS_THEN_BRACKET, ...overrides },
    });
    return {
      response,
      bracket: response.statusCode === 201 ? bracketSchema.parse(response.json()) : null,
    };
  }

  async function importPlayers(session: Session, csv: string, shouldForcePolicyConflicts = false) {
    return session.server.inject({
      method: 'POST',
      url: buildAdminPlayersImportPath(session.tournamentId),
      headers: session.headers,
      payload: { rows: rowsOfCsv(csv), shouldForcePolicyConflicts },
    });
  }

  function csvOfPlayers(count: number, bracketName: string): string {
    return Array.from(
      { length: count },
      (_unused, index) => `Nom${index + 1};Prenom${index + 1};${1000 - index * 10};${bracketName}`,
    ).join('\n');
  }

  async function listPlayers(session: Session) {
    const response = await session.server.inject({
      method: 'GET',
      url: buildAdminPlayersPath(session.tournamentId),
      headers: session.headers,
    });
    return playerListResponseSchema.parse(response.json()).players;
  }

  describe('access and isolation', () => {
    it('requires the referee token', async () => {
      const session = await openSession();

      const response = await session.server.inject({
        method: 'GET',
        url: buildAdminPlayersPath(session.tournamentId),
      });

      expect(response.statusCode).toBe(401);
    });

    it('keeps players and brackets of a tournament invisible from another one', async () => {
      const first = await openSession();
      const second = await createSession(first.server);
      await importPlayers(first, 'Martin;Lucas;1790');
      const [lucas] = await listPlayers(first);

      const secondPlayers = await listPlayers(second);
      const crossAccess = await second.server.inject({
        method: 'PATCH',
        url: buildAdminPlayerPath(second.tournamentId, lucas!.id),
        headers: second.headers,
        payload: { firstName: 'X', lastName: 'Y', rating: 1 },
      });

      expect(secondPlayers).toEqual([]);
      expect(crossAccess.statusCode).toBe(404);
      expect(crossAccess.json()).toEqual({ error: 'PLAYER_NOT_FOUND' });
    });
  });

  describe('players', () => {
    it('creates, lists, updates and deletes a player', async () => {
      const session = await openSession();
      const url = buildAdminPlayersPath(session.tournamentId);

      const created = await session.server.inject({
        method: 'POST',
        url,
        headers: session.headers,
        payload: { firstName: ' Lucas ', lastName: 'Martin' },
      });
      const player = playerSchema.parse(created.json());
      const updated = await session.server.inject({
        method: 'PATCH',
        url: buildAdminPlayerPath(session.tournamentId, player.id),
        headers: session.headers,
        payload: { firstName: 'Lucas', lastName: 'Martin', rating: 1790 },
      });
      const deleted = await session.server.inject({
        method: 'DELETE',
        url: buildAdminPlayerPath(session.tournamentId, player.id),
        headers: session.headers,
      });

      expect(created.statusCode).toBe(201);
      expect(player).toMatchObject({ firstName: 'Lucas', rating: 0, globalStatus: 'PRESENT' });
      expect(playerSchema.parse(updated.json()).rating).toBe(1790);
      expect(deleted.statusCode).toBe(204);
      await expect(listPlayers(session)).resolves.toEqual([]);
    });

    it('rejects an invalid player with its violations', async () => {
      const session = await openSession();

      const response = await session.server.inject({
        method: 'POST',
        url: buildAdminPlayersPath(session.tournamentId),
        headers: session.headers,
        payload: { firstName: '', lastName: 'Martin', rating: -1 },
      });

      expect(response.statusCode).toBe(400);
      expect(response.json()).toEqual({
        error: 'INVALID_PLAYER',
        violations: ['FIRST_NAME_REQUIRED', 'RATING_INVALID'],
      });
    });
  });

  describe('brackets', () => {
    it('creates, lists, updates and deletes a draft bracket', async () => {
      const session = await openSession();
      const { response, bracket } = await createBracket(session);
      const list = await session.server.inject({
        method: 'GET',
        url: buildAdminBracketsPath(session.tournamentId),
        headers: session.headers,
      });
      const updated = await session.server.inject({
        method: 'PATCH',
        url: buildAdminBracketPath(session.tournamentId, bracket!.id),
        headers: session.headers,
        payload: { ...POOLS_THEN_BRACKET, setsToWin: 2, pointsPerSet: 15 },
      });
      const deleted = await session.server.inject({
        method: 'DELETE',
        url: buildAdminBracketPath(session.tournamentId, bracket!.id),
        headers: session.headers,
      });

      expect(response.statusCode).toBe(201);
      expect(bracket).toMatchObject({
        status: 'BROUILLON',
        registeredPlayerCount: 0,
        setsToWin: 3,
      });
      expect(bracket?.poolPhase).toEqual(POOLS_THEN_BRACKET.poolPhase);
      expect(bracketListResponseSchema.parse(list.json()).brackets).toHaveLength(1);
      expect(bracketSchema.parse(updated.json())).toMatchObject({ setsToWin: 2, pointsPerSet: 15 });
      expect(deleted.statusCode).toBe(204);
    });

    it('stores a direct knockout without pool settings', async () => {
      const session = await openSession();

      const { bracket } = await createBracket(session, {
        name: 'Direct',
        format: 'TABLEAU_DIRECT',
        poolPhase: null,
      });

      expect(bracket).toMatchObject({ format: 'TABLEAU_DIRECT', poolPhase: null });
    });

    it('rejects an invalid configuration and a duplicated name', async () => {
      const session = await openSession();
      await createBracket(session);

      const invalid = await createBracket(session, {
        name: 'Autre',
        setsToWin: 9,
        poolPhase: null,
      });
      const duplicate = await createBracket(session, { name: 'SENIORS m' });

      expect(invalid.response.statusCode).toBe(400);
      expect(invalid.response.json()).toEqual({
        error: 'INVALID_BRACKET_CONFIGURATION',
        violations: ['SETS_TO_WIN_INVALID', 'POOL_SETTINGS_REQUIRED'],
      });
      expect(duplicate.response.statusCode).toBe(409);
      expect(duplicate.response.json()).toEqual({ error: 'BRACKET_NAME_ALREADY_USED' });
    });

    it('answers 404 for an unknown bracket', async () => {
      const session = await openSession();

      const response = await session.server.inject({
        method: 'GET',
        url: buildAdminBracketPath(session.tournamentId, '0192f3a4-7b1c-7d2e-8f3a-5c6d7e8f9a0b'),
        headers: session.headers,
      });

      expect(response.statusCode).toBe(404);
      expect(response.json()).toEqual({ error: 'BRACKET_NOT_FOUND' });
    });
  });

  describe('registrations', () => {
    async function playerAndBrackets(session: Session) {
      const first = (await createBracket(session, { name: 'A' })).bracket!;
      const second = (await createBracket(session, { name: 'B' })).bracket!;
      const third = (await createBracket(session, { name: 'C' })).bracket!;
      await importPlayers(session, 'Martin;Lucas;100');
      const [player] = await listPlayers(session);
      return { player: player!, brackets: [first, second, third] };
    }

    const register = (
      session: Session,
      playerId: string,
      bracketId: string,
      shouldForce?: boolean,
    ) =>
      session.server.inject({
        method: 'POST',
        url: buildAdminPlayerRegistrationsPath(session.tournamentId, playerId),
        headers: session.headers,
        payload: { bracketId, shouldForce },
      });

    it('registers and unregisters a player', async () => {
      const session = await openSession();
      const { player, brackets } = await playerAndBrackets(session);

      const registered = await register(session, player.id, brackets[0]!.id);
      const duplicate = await register(session, player.id, brackets[0]!.id);
      const unregistered = await session.server.inject({
        method: 'DELETE',
        url: buildAdminPlayerRegistrationPath(session.tournamentId, player.id, brackets[0]!.id),
        headers: session.headers,
      });
      const unregisteredAgain = await session.server.inject({
        method: 'DELETE',
        url: buildAdminPlayerRegistrationPath(session.tournamentId, player.id, brackets[0]!.id),
        headers: session.headers,
      });

      expect(playerSchema.parse(registered.json()).bracketIds).toEqual([brackets[0]!.id]);
      expect(duplicate.statusCode).toBe(409);
      expect(duplicate.json()).toEqual({ error: 'ALREADY_REGISTERED' });
      expect(playerSchema.parse(unregistered.json()).bracketIds).toEqual([]);
      expect(unregisteredAgain.statusCode).toBe(404);
      expect(unregisteredAgain.json()).toEqual({ error: 'NOT_REGISTERED' });
    });

    it('warns about the multi-bracket limit and lets the referee force the registration', async () => {
      const session = await openSession();
      const { player, brackets } = await playerAndBrackets(session);
      await register(session, player.id, brackets[0]!.id);
      await register(session, player.id, brackets[1]!.id);

      const warned = await register(session, player.id, brackets[2]!.id);
      const forced = await register(session, player.id, brackets[2]!.id, true);

      expect(warned.statusCode).toBe(409);
      expect(warned.json()).toEqual({
        error: 'REGISTRATION_POLICY_CONFLICT',
        conflict: { kind: 'MAX_BRACKETS_REACHED', maximumBracketsPerPlayer: 2 },
      });
      expect(playerSchema.parse(forced.json()).bracketIds).toHaveLength(3);
    });
  });

  describe('CSV import', () => {
    it('creates the players with their registrations', async () => {
      const session = await openSession();
      const { bracket } = await createBracket(session);

      const response = await importPlayers(
        session,
        `Nom;Prenom;Niveau;Tableaux\n${csvOfPlayers(24, 'Seniors M')}`,
      );

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({ createdPlayerCount: 24, registrationCount: 24 });
      const players = await listPlayers(session);
      expect(players).toHaveLength(24);
      expect(players.every((player) => player.globalStatus === 'PRESENT')).toBe(true);
      expect(players.every((player) => player.bracketIds[0] === bracket!.id)).toBe(true);
    });

    it('rejects the whole file with the line errors and creates nobody', async () => {
      const session = await openSession();
      await createBracket(session);

      const response = await importPlayers(
        session,
        'Martin;Lucas;1;Seniors M\nDupont;Léa;1;Inconnu',
      );

      expect(response.statusCode).toBe(422);
      expect(response.json()).toEqual({
        error: 'PLAYER_IMPORT_REJECTED',
        lineErrors: [{ lineNumber: 2, code: 'UNKNOWN_BRACKET', detail: 'Inconnu' }],
        hasOnlyForceableErrors: false,
      });
      await expect(listPlayers(session)).resolves.toEqual([]);
    });

    it('offers to force a policy conflict', async () => {
      const session = await openSession();
      await createBracket(session, { name: 'A' });
      await createBracket(session, { name: 'B' });
      await createBracket(session, { name: 'C' });
      const csv = 'Martin;Lucas;1;A, B, C';

      const rejected = await importPlayers(session, csv);
      const forced = await importPlayers(session, csv, true);

      expect(rejected.statusCode).toBe(422);
      expect(rejected.json()).toMatchObject({ hasOnlyForceableErrors: true });
      expect(forced.json()).toEqual({ createdPlayerCount: 1, registrationCount: 3 });
    });
  });

  describe('pools, start and forfeit', () => {
    async function bracketWithPlayers(session: Session, playerCount: number) {
      const { bracket } = await createBracket(session);
      await importPlayers(session, csvOfPlayers(playerCount, 'Seniors M'));
      return bracket!;
    }

    const generate = (session: Session, bracketId: string) =>
      session.server.inject({
        method: 'POST',
        url: buildAdminGeneratePoolsPath(session.tournamentId, bracketId),
        headers: session.headers,
      });

    it('generates balanced pools with their matches, replacing the previous ones', async () => {
      const session = await openSession();
      const bracket = await bracketWithPlayers(session, 10);

      const first = bracketDetailSchema.parse((await generate(session, bracket.id)).json());
      const second = bracketDetailSchema.parse((await generate(session, bracket.id)).json());

      expect(first.pools.map((pool) => [pool.name, pool.playerIds.length])).toEqual([
        ['A', 4],
        ['B', 3],
        ['C', 3],
      ]);
      expect(first.matches).toHaveLength(12);
      expect(first.matches.every((match) => match.status === 'PRET')).toBe(true);
      const firstPoolMatches = first.matches.filter((match) => match.poolId === first.pools[0]!.id);
      expect(firstPoolMatches.map((match) => match.position)).toEqual([1, 2, 3, 4, 5, 6]);
      expect(second.pools.map((pool) => pool.id)).not.toEqual(first.pools.map((pool) => pool.id));
      expect(second.matches).toHaveLength(12);
    });

    it('explains why pools cannot be generated', async () => {
      const session = await openSession();
      const direct = (
        await createBracket(session, { name: 'Direct', format: 'TABLEAU_DIRECT', poolPhase: null })
      ).bracket!;
      const small = await bracketWithPlayers(session, 5);

      const noPools = await generate(session, direct.id);
      const badDistribution = await generate(session, small.id);

      expect(noPools.statusCode).toBe(409);
      expect(noPools.json()).toEqual({
        error: 'POOLS_NOT_GENERATABLE',
        violations: ['FORMAT_HAS_NO_POOLS'],
      });
      expect(badDistribution.json()).toEqual({
        error: 'POOLS_NOT_GENERATABLE',
        violations: ['NO_VALID_POOL_DISTRIBUTION'],
      });
    });

    it('moves a player between pools and recomputes both pools matches', async () => {
      const session = await openSession();
      const bracket = await bracketWithPlayers(session, 10);
      const detail = bracketDetailSchema.parse((await generate(session, bracket.id)).json());
      const [poolA, poolB] = detail.pools;

      const response = await session.server.inject({
        method: 'POST',
        url: buildAdminMovePlayerPath(session.tournamentId, bracket.id),
        headers: session.headers,
        payload: { playerId: poolA!.playerIds[3], targetPoolId: poolB!.id },
      });
      const moved = bracketDetailSchema.parse(response.json());

      expect(moved.pools.map((pool) => pool.playerIds.length)).toEqual([3, 4, 3]);
      expect(moved.matches.filter((match) => match.poolId === poolB!.id)).toHaveLength(6);
      expect(moved.matches).toHaveLength(12);
    });

    it('rejects a move to the pool the player is already in', async () => {
      const session = await openSession();
      const bracket = await bracketWithPlayers(session, 6);
      const detail = bracketDetailSchema.parse((await generate(session, bracket.id)).json());

      const response = await session.server.inject({
        method: 'POST',
        url: buildAdminMovePlayerPath(session.tournamentId, bracket.id),
        headers: session.headers,
        payload: { playerId: detail.pools[0]!.playerIds[0], targetPoolId: detail.pools[0]!.id },
      });

      expect(response.statusCode).toBe(409);
      expect(response.json()).toEqual({
        error: 'POOL_MOVE_REJECTED',
        violations: ['PLAYER_ALREADY_IN_TARGET_POOL'],
      });
    });

    it('starts the bracket, freezes it and awards a forfeiting player matches to his opponents', async () => {
      const session = await openSession();
      const bracket = await bracketWithPlayers(session, 6);
      const detail = bracketDetailSchema.parse((await generate(session, bracket.id)).json());
      const startResponse = await session.server.inject({
        method: 'POST',
        url: buildAdminStartBracketPath(session.tournamentId, bracket.id),
        headers: session.headers,
      });
      const forfeitingId = detail.pools[0]!.playerIds[0]!;

      const frozenGeneration = await generate(session, bracket.id);
      const forfeit = await session.server.inject({
        method: 'PUT',
        url: buildAdminPlayerStatusPath(session.tournamentId, forfeitingId),
        headers: session.headers,
        payload: { globalStatus: 'FORFAIT' },
      });
      const change = changePlayerStatusResponseSchema.parse(forfeit.json());
      const after = bracketDetailSchema.parse(
        (
          await session.server.inject({
            method: 'GET',
            url: buildAdminBracketPath(session.tournamentId, bracket.id),
            headers: session.headers,
          })
        ).json(),
      );
      const lateRegistration = await session.server.inject({
        method: 'POST',
        url: buildAdminPlayerRegistrationsPath(session.tournamentId, forfeitingId),
        headers: session.headers,
        payload: { bracketId: bracket.id },
      });

      expect(bracketDetailSchema.parse(startResponse.json()).bracket.status).toBe('ACTIF');
      expect(frozenGeneration.statusCode).toBe(409);
      expect(frozenGeneration.json()).toEqual({ error: 'BRACKET_NOT_EDITABLE' });
      expect(change.forfeitCascade).toEqual({ awardedMatchCount: 2 });
      const forfeitedMatches = after.matches.filter(
        (match) => match.forfeitedPlayerId === forfeitingId,
      );
      expect(forfeitedMatches).toHaveLength(2);
      expect(forfeitedMatches.every((match) => match.status === 'TERMINE')).toBe(true);
      expect(
        forfeitedMatches.every(
          (match) => match.winnerId !== null && match.winnerId !== forfeitingId,
        ),
      ).toBe(true);
      expect(after.matches.filter((match) => match.status === 'PRET')).toHaveLength(4);
      expect(lateRegistration.statusCode).toBe(409);
    });

    it('refuses to start before the pools are generated and to delete a player of a started bracket', async () => {
      const session = await openSession();
      const bracket = await bracketWithPlayers(session, 6);

      const early = await session.server.inject({
        method: 'POST',
        url: buildAdminStartBracketPath(session.tournamentId, bracket.id),
        headers: session.headers,
      });
      await generate(session, bracket.id);
      await session.server.inject({
        method: 'POST',
        url: buildAdminStartBracketPath(session.tournamentId, bracket.id),
        headers: session.headers,
      });
      const [player] = await listPlayers(session);
      const deletion = await session.server.inject({
        method: 'DELETE',
        url: buildAdminPlayerPath(session.tournamentId, player!.id),
        headers: session.headers,
      });

      expect(early.statusCode).toBe(409);
      expect(early.json()).toEqual({ error: 'POOLS_NOT_GENERATED' });
      expect(deletion.statusCode).toBe(409);
      expect(deletion.json()).toEqual({ error: 'PLAYER_IN_STARTED_BRACKET' });
    });
  });
});
