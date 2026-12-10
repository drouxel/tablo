import {
  CREATE_TOURNAMENT_PATH,
  bracketDetailSchema,
  bracketRankingSchema,
  bracketSchema,
  buildAdminBracketPath,
  buildAdminBracketRankingPath,
  buildAdminBracketsPath,
  buildAdminFinalPhasePath,
  buildAdminGeneratePoolsPath,
  buildAdminMatchActionPath,
  buildAdminPlayersImportPath,
  buildAdminPoolTieOrderPath,
  buildAdminRankingsPath,
  buildAdminStartBracketPath,
  buildLiveViewPath,
  createTournamentResponseSchema,
  finalPhaseSchema,
  liveViewSchema,
  tournamentRankingsSchema,
  type BracketDetail,
  type FinalPhase,
} from '@tablo/contracts';
import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
import { rowsOfCsv } from '../../../test-support/import-rows';
import { createTestServer, type TestServer } from '../../../test-support/create-test-server';

const PLAYER_1_WINS = [
  { player1Points: 11, player2Points: 8 },
  { player1Points: 11, player2Points: 6 },
  { player1Points: 11, player2Points: 9 },
];
const PLAYER_2_WINS = PLAYER_1_WINS.map((set) => ({
  player1Points: set.player2Points,
  player2Points: set.player1Points,
}));

interface Session {
  readonly server: FastifyInstance;
  readonly tournamentId: string;
  readonly headers: { authorization: string };
}

describe('final phase routes', () => {
  let testServer: TestServer | undefined;

  afterEach(async () => {
    await testServer?.server.close();
    await testServer?.dependencies.database.destroy();
    testServer = undefined;
  });

  async function openSession(): Promise<Session> {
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
            scoreEntryMode: 'QR_CODE',
            pin: '2468',
          },
        })
      ).json(),
    );
    return {
      server,
      tournamentId: created.tournamentId,
      headers: { authorization: `Bearer ${created.accessToken}` },
    };
  }

  async function createBracket(session: Session, overrides: object) {
    const response = await session.server.inject({
      method: 'POST',
      url: buildAdminBracketsPath(session.tournamentId),
      headers: session.headers,
      payload: {
        name: 'Seniors M',
        format: 'POULES_PUIS_TABLEAU',
        setsToWin: 3,
        pointsPerSet: 11,
        exclusiveGroup: null,
        poolPhase: {
          poolSize: 4,
          qualifiersPerPool: 2,
          hasConsolation: true,
          hasMainFullRanking: true,
          hasConsolationFullRanking: false,
        },
        ...overrides,
      },
    });
    return bracketSchema.parse(response.json());
  }

  async function importPlayers(session: Session, bracketName: string, count: number) {
    const csv = Array.from(
      { length: count },
      (_unused, index) => `Nom${index + 1};Prenom${index + 1};${1000 - index * 10};${bracketName}`,
    ).join('\n');
    await session.server.inject({
      method: 'POST',
      url: buildAdminPlayersImportPath(session.tournamentId),
      headers: session.headers,
      payload: { rows: rowsOfCsv(csv), shouldForcePolicyConflicts: false },
    });
  }

  async function post(session: Session, url: string, payload?: object) {
    return session.server.inject({
      method: 'POST',
      url,
      headers: session.headers,
      ...(payload === undefined ? {} : { payload }),
    });
  }

  async function startPools(session: Session, bracketId: string): Promise<BracketDetail> {
    await post(session, buildAdminGeneratePoolsPath(session.tournamentId, bracketId));
    const started = await post(
      session,
      buildAdminStartBracketPath(session.tournamentId, bracketId),
    );
    return bracketDetailSchema.parse(started.json());
  }

  async function finish(session: Session, matchId: string, winnerSide: 1 | 2) {
    await post(session, buildAdminMatchActionPath(session.tournamentId, matchId, 'assign'), {
      tableNumber: 1,
    });
    return post(session, buildAdminMatchActionPath(session.tournamentId, matchId, 'validate'), {
      sets: winnerSide === 1 ? PLAYER_1_WINS : PLAYER_2_WINS,
    });
  }

  async function playPools(session: Session, detail: BracketDetail) {
    for (const match of detail.matches) {
      const pool = detail.pools.find((candidate) => candidate.id === match.poolId)!;
      const isPlayer1Stronger =
        pool.playerIds.indexOf(match.player1Id!) < pool.playerIds.indexOf(match.player2Id!);
      await finish(session, match.id, isPlayer1Stronger ? 1 : 2);
    }
  }

  const finalPhaseUrl = (session: Session, bracketId: string) =>
    buildAdminFinalPhasePath(session.tournamentId, bracketId);

  async function readFinalPhase(session: Session, bracketId: string): Promise<FinalPhase> {
    const response = await session.server.inject({
      method: 'GET',
      url: finalPhaseUrl(session, bracketId),
      headers: session.headers,
    });
    return finalPhaseSchema.parse(response.json());
  }

  it('generates the final phase, runs the tree, corrects with cascade and ranks the players', async () => {
    const session = await openSession();
    const bracket = await createBracket(session, {});
    await importPlayers(session, bracket.name, 8);
    const detail = await startPools(session, bracket.id);

    const notReady = await post(session, finalPhaseUrl(session, bracket.id));
    await playPools(session, detail);
    const generated = await post(session, finalPhaseUrl(session, bracket.id));
    const again = await post(session, finalPhaseUrl(session, bracket.id));

    expect(notReady.statusCode).toBe(409);
    expect(notReady.json()).toEqual({
      error: 'FINAL_PHASE_NOT_READY',
      blockers: ['POOLS_NOT_FINISHED'],
    });
    expect(generated.statusCode).toBe(200);
    expect(again.json()).toEqual({ error: 'FINAL_PHASE_ALREADY_GENERATED' });
    const view = finalPhaseSchema.parse(generated.json());
    const [main, consolation] = view.trees;
    expect(main).toMatchObject({ tree: 'MAIN', entrantCount: 4, hasFullRanking: true });
    expect(consolation).toMatchObject({ tree: 'CONSOLATION', entrantCount: 4 });
    const nodeOf = (label: string) => main!.nodes.find((node) => node.matchLabel === label)!;

    await finish(session, nodeOf('Demi-finale 1').match.matchId, 1);
    await finish(session, nodeOf('Demi-finale 2').match.matchId, 1);
    const final = (await readFinalPhase(session, bracket.id)).trees[0]!.nodes.find(
      (node) => node.matchLabel === 'Finale',
    )!;
    await finish(session, final.match.matchId, 1);
    const confirmation = await post(
      session,
      buildAdminMatchActionPath(
        session.tournamentId,
        nodeOf('Demi-finale 1').match.matchId,
        'correct',
      ),
      { sets: PLAYER_2_WINS },
    );
    const confirmed = await post(
      session,
      buildAdminMatchActionPath(
        session.tournamentId,
        nodeOf('Demi-finale 1').match.matchId,
        'correct',
      ),
      { sets: PLAYER_2_WINS, confirmInvalidation: true },
    );

    expect(confirmation.statusCode).toBe(409);
    expect(confirmation.json()).toMatchObject({
      error: 'CORRECTION_NEEDS_CONFIRMATION',
      invalidatedMatches: [{ matchId: final.match.matchId, label: 'Finale' }],
    });
    expect(confirmed.statusCode).toBe(200);
    const reopened = (await readFinalPhase(session, bracket.id)).trees[0]!.nodes.find(
      (node) => node.matchLabel === 'Finale',
    )!;
    expect(reopened.match).toMatchObject({ status: 'PRET', winnerId: null });
  });

  it('blocks a correction that would change a match in progress, over HTTP', async () => {
    const session = await openSession();
    const bracket = await createBracket(session, {});
    await importPlayers(session, bracket.name, 8);
    await playPools(session, await startPools(session, bracket.id));
    const [main] = (await post(session, finalPhaseUrl(session, bracket.id))).json<FinalPhase>()
      .trees;
    const semi1 = main!.nodes.find((node) => node.matchLabel === 'Demi-finale 1')!;
    const semi2 = main!.nodes.find((node) => node.matchLabel === 'Demi-finale 2')!;
    await finish(session, semi1.match.matchId, 1);
    await finish(session, semi2.match.matchId, 1);
    const final = (await readFinalPhase(session, bracket.id)).trees[0]!.nodes.find(
      (node) => node.matchLabel === 'Finale',
    )!;
    await post(
      session,
      buildAdminMatchActionPath(session.tournamentId, final.match.matchId, 'assign'),
      {
        tableNumber: 2,
      },
    );

    const blocked = await post(
      session,
      buildAdminMatchActionPath(session.tournamentId, semi1.match.matchId, 'correct'),
      { sets: PLAYER_2_WINS, confirmInvalidation: true },
    );

    expect(blocked.statusCode).toBe(409);
    expect(blocked.json()).toMatchObject({
      error: 'CORRECTION_BLOCKED',
      blockingMatches: [{ matchId: final.match.matchId }],
    });
  });

  it('ranks the brackets and exposes the trees on the public live view', async () => {
    const session = await openSession();
    const bracket = await createBracket(session, {
      poolPhase: {
        poolSize: 4,
        qualifiersPerPool: 2,
        hasConsolation: false,
        hasMainFullRanking: false,
        hasConsolationFullRanking: false,
      },
    });
    await importPlayers(session, bracket.name, 8);
    await playPools(session, await startPools(session, bracket.id));
    await post(session, finalPhaseUrl(session, bracket.id));

    const ranking = bracketRankingSchema.parse(
      (
        await session.server.inject({
          method: 'GET',
          url: buildAdminBracketRankingPath(session.tournamentId, bracket.id),
          headers: session.headers,
        })
      ).json(),
    );
    const rankings = tournamentRankingsSchema.parse(
      (
        await session.server.inject({
          method: 'GET',
          url: buildAdminRankingsPath(session.tournamentId),
          headers: session.headers,
        })
      ).json(),
    );
    const live = liveViewSchema.parse(
      (
        await session.server.inject({
          method: 'GET',
          url: buildLiveViewPath(session.tournamentId),
        })
      ).json(),
    );
    const detail = bracketDetailSchema.parse(
      (
        await session.server.inject({
          method: 'GET',
          url: buildAdminBracketPath(session.tournamentId, bracket.id),
          headers: session.headers,
        })
      ).json(),
    );

    expect(ranking.isComplete).toBe(false);
    expect(ranking.sections.map((section) => section.title)).toEqual([
      'Tableau principal',
      'Non qualifiés',
    ]);
    expect(rankings.brackets).toHaveLength(1);
    expect(live.brackets[0]!.trees).toHaveLength(1);
    expect(live.brackets[0]!.trees[0]!.nodes.length).toBeGreaterThan(0);
    expect(detail.matches.every((match) => match.poolId !== null)).toBe(true);
  });

  it('orders a tied pool, refuses invalid orders and resets the final phase', async () => {
    const session = await openSession();
    const bracket = await createBracket(session, {
      poolPhase: {
        poolSize: 3,
        qualifiersPerPool: 2,
        hasConsolation: false,
        hasMainFullRanking: false,
        hasConsolationFullRanking: false,
      },
    });
    await importPlayers(session, bracket.name, 3);
    const detail = await startPools(session, bracket.id);
    const pool = detail.pools[0]!;
    for (const match of detail.matches) {
      const gap =
        pool.playerIds.indexOf(match.player2Id!) - pool.playerIds.indexOf(match.player1Id!);
      await finish(session, match.id, gap === 2 ? 2 : 1);
    }
    const tieOrderUrl = (poolId: string) =>
      buildAdminPoolTieOrderPath(session.tournamentId, bracket.id, poolId);
    const putOrder = (poolId: string, playerIds: string[]) =>
      session.server.inject({
        method: 'PUT',
        url: tieOrderUrl(poolId),
        headers: session.headers,
        payload: { playerIds },
      });

    const blocked = await readFinalPhase(session, bracket.id);
    const stranger = await putOrder(pool.id, ['0192f3a4-7b1c-7d2e-8f3a-5c6d7e8f9a0b']);
    const unknownPool = await putOrder('0192f3a4-7b1c-7d2e-8f3a-5c6d7e8f9a0b', []);
    const ordered = await putOrder(pool.id, [...pool.playerIds]);
    await post(session, finalPhaseUrl(session, bracket.id));
    const reset = await session.server.inject({
      method: 'DELETE',
      url: finalPhaseUrl(session, bracket.id),
      headers: session.headers,
    });
    const resetAgain = await session.server.inject({
      method: 'DELETE',
      url: finalPhaseUrl(session, bracket.id),
      headers: session.headers,
    });

    expect(blocked.blockers).toEqual(['UNRESOLVED_TIES']);
    expect(stranger.statusCode).toBe(400);
    expect(stranger.json()).toEqual({ error: 'POOL_TIE_ORDER_INVALID' });
    expect(unknownPool.statusCode).toBe(404);
    expect(unknownPool.json()).toEqual({ error: 'POOL_NOT_FOUND' });
    expect(finalPhaseSchema.parse(ordered.json())).toMatchObject({ canGenerate: true });
    expect(reset.statusCode).toBe(200);
    expect(finalPhaseSchema.parse(reset.json())).toMatchObject({ isGenerated: false });
    expect(resetAgain.statusCode).toBe(409);
    expect(resetAgain.json()).toEqual({ error: 'FINAL_PHASE_NOT_GENERATED' });
  });

  it('builds the tree of a direct bracket when it starts', async () => {
    const session = await openSession();
    const bracket = await createBracket(session, {
      name: 'Direct',
      format: 'TABLEAU_DIRECT',
      poolPhase: null,
    });
    await importPlayers(session, bracket.name, 5);

    await post(session, buildAdminStartBracketPath(session.tournamentId, bracket.id));
    const view = await readFinalPhase(session, bracket.id);
    const generation = await post(session, finalPhaseUrl(session, bracket.id));

    expect(view).toMatchObject({ isGenerated: true, canGenerate: false });
    expect(view.trees[0]!.nodes.map((node) => node.matchLabel)).toEqual([
      'Barrage 1',
      'Demi-finale 1',
      'Demi-finale 2',
      'Finale',
    ]);
    expect(generation.statusCode).toBe(409);
    expect(generation.json()).toEqual({ error: 'FINAL_PHASE_NOT_APPLICABLE' });
  });
});
