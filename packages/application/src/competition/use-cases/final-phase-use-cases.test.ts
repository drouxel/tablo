import type { SetScore } from '@tablo/domain';
import { describe, expect, it } from 'vitest';
import {
  BracketNotFoundError,
  CorrectionBlockedError,
  CorrectionNeedsConfirmationError,
  FinalPhaseAlreadyGeneratedError,
  FinalPhaseNotApplicableError,
  FinalPhaseNotGeneratedError,
  FinalPhaseNotReadyError,
  FinalPhaseResetRefusedError,
  PoolNotFoundError,
  PoolTieOrderInvalidError,
} from '../errors';
import {
  addBracket,
  addRegisteredPlayers,
  createCompetitionContext,
  type CompetitionContext,
} from '../testing/competition-context';
import { changePlayerStatus } from './change-player-status';
import {
  generateFinalPhase,
  getFinalPhase,
  resetFinalPhase,
  setPoolTieOrder,
} from './final-phase-use-cases';
import { getBracketRanking, getTournamentRankings } from './final-phase-views';
import {
  assignMatchToTable,
  correctMatchResult,
  declareMatchForfeit,
  validateMatch,
} from './match-commands';
import { generateBracketPools, startBracket } from './pool-use-cases';

const PLAYER_1_WINS: SetScore[] = [
  { player1Points: 11, player2Points: 8 },
  { player1Points: 11, player2Points: 6 },
  { player1Points: 11, player2Points: 9 },
];
const PLAYER_2_WINS: SetScore[] = PLAYER_1_WINS.map((set) => ({
  player1Points: set.player2Points,
  player2Points: set.player1Points,
}));

const TWO_POOLS_OF_FOUR = {
  poolPhase: {
    poolSize: 4 as const,
    qualifiersPerPool: 2,
    hasConsolation: true,
    hasMainFullRanking: true,
    hasConsolationFullRanking: false,
  },
};

async function finish(context: CompetitionContext, matchId: string, winnerSide: 1 | 2 = 1) {
  await assignMatchToTable(context.dependencies, context.tournamentId, matchId, 1);
  await validateMatch(
    context.dependencies,
    context.tournamentId,
    matchId,
    winnerSide === 1 ? PLAYER_1_WINS : PLAYER_2_WINS,
  );
}

async function startedPools(
  overrides: Parameters<typeof addBracket>[1] = TWO_POOLS_OF_FOUR,
  playerCount = 8,
) {
  const context = await createCompetitionContext();
  const bracket = await addBracket(context, overrides);
  const players = await addRegisteredPlayers(context, bracket.id, playerCount);
  await generateBracketPools(context.dependencies, context.tournamentId, bracket.id);
  await startBracket(context.dependencies, context.tournamentId, bracket.id);
  return { context, bracket, players };
}

/** Le mieux placé de la poule (ordre de tête de série) gagne tous ses matchs : classement sans égalité. */
async function playPools(context: CompetitionContext, bracketId: string) {
  const pools = await context.repositories.pools.listByBracket(context.tournamentId, bracketId);
  const matches = await context.repositories.matches.listByBracket(context.tournamentId, bracketId);
  for (const match of matches.filter((candidate) => candidate.phase === 'POOL')) {
    const pool = pools.find((candidate) => candidate.id === match.poolId)!;
    const isPlayer1Stronger =
      pool.playerIds.indexOf(match.player1Id!) < pool.playerIds.indexOf(match.player2Id!);
    await finish(context, match.id, isPlayer1Stronger ? 1 : 2);
  }
}

const phaseOf = (context: CompetitionContext, bracketId: string) =>
  getFinalPhase(context.repositories, context.tournamentId, bracketId);

const generate = (context: CompetitionContext, bracketId: string) =>
  generateFinalPhase(context.dependencies, context.tournamentId, bracketId);

async function treeMatchOf(context: CompetitionContext, bracketId: string, nodeKey: string) {
  const matches = await context.repositories.matches.listByBracket(context.tournamentId, bracketId);
  return matches.find((match) => match.nodeKey === nodeKey)!;
}

describe('final phase generation', () => {
  it('is blocked while the pools are not finished', async () => {
    const { context, bracket } = await startedPools();

    const view = await phaseOf(context, bracket.id);

    expect(view).toMatchObject({
      isGenerated: false,
      canGenerate: false,
      blockers: ['POOLS_NOT_FINISHED'],
    });
    expect(view.pools).toHaveLength(2);
    await expect(generate(context, bracket.id)).rejects.toThrow(FinalPhaseNotReadyError);
  });

  it('builds the main tree and the consolation from the pool rankings and notifies', async () => {
    const { context, bracket } = await startedPools();
    await playPools(context, bracket.id);
    context.eventBus.clear();

    const view = await generate(context, bracket.id);

    expect(view).toMatchObject({ isGenerated: true, canGenerate: false, blockers: [] });
    const [main, consolation] = view.trees;
    expect(main).toMatchObject({ tree: 'MAIN', entrantCount: 4, hasFullRanking: true });
    expect(main!.nodes.map((node) => node.matchLabel)).toEqual([
      'Demi-finale 1',
      'Demi-finale 2',
      'Places 3 à 4 · Match pour la 3e place',
      'Finale',
    ]);
    expect(main!.nodes[0]!.match).toMatchObject({ status: 'PRET' });
    expect(main!.nodes[3]!.match).toMatchObject({ status: 'EN_ATTENTE', player1: null });
    expect(main!.nodes[3]!.slot1Label).toBe('Vainqueur Demi-finale 1');
    expect(consolation).toMatchObject({ tree: 'CONSOLATION', entrantCount: 4 });
    expect(consolation!.nodes[0]!.match.status).toBe('PRET');
    expect(context.eventBus.typesOf('PUBLIC')).toContain('bracket-changed');
    expect(context.eventBus.typesOf('ADMIN')).toContain('room-changed');
  });

  it('puts the best pool winners against the weakest qualifiers', async () => {
    const { context, bracket, players } = await startedPools();
    await playPools(context, bracket.id);

    const [main] = (await generate(context, bracket.id)).trees;

    const firstSemi = main!.nodes[0]!.match;
    expect([firstSemi.player1?.id, firstSemi.player2?.id]).toContain(players[0]!.id);
  });

  it('labels the matches in the call queue and in the pools-free room views', async () => {
    const { context, bracket } = await startedPools();
    await playPools(context, bracket.id);
    await generate(context, bracket.id);

    const matches = await context.repositories.matches.listByBracket(
      context.tournamentId,
      bracket.id,
    );

    const treeMatch = matches.find((match) => match.nodeKey !== null && match.status === 'PRET')!;
    expect(treeMatch.phase).toMatch(/MAIN|CONSOLATION/);
    expect(treeMatch.roundName).toMatch(/Demi-finale|Consolante · Demi-finale/);
  });

  it('refuses a second generation, an unknown bracket and a format without final phase', async () => {
    const { context, bracket } = await startedPools();
    await playPools(context, bracket.id);
    await generate(context, bracket.id);
    const single = await addBracket(context, {
      name: 'Poule unique',
      format: 'POULE_UNIQUE',
      poolPhase: null,
    });

    await expect(generate(context, bracket.id)).rejects.toThrow(FinalPhaseAlreadyGeneratedError);
    await expect(generate(context, 'unknown')).rejects.toThrow(BracketNotFoundError);
    await expect(generate(context, single.id)).rejects.toThrow(FinalPhaseNotApplicableError);
  });

  it('refuses to correct a pool result once the final phase exists', async () => {
    const { context, bracket } = await startedPools();
    await playPools(context, bracket.id);
    await generate(context, bracket.id);
    const poolMatch = (
      await context.repositories.matches.listByBracket(context.tournamentId, bracket.id)
    ).find((match) => match.phase === 'POOL')!;

    await expect(
      correctMatchResult(context.dependencies, context.tournamentId, poolMatch.id, PLAYER_2_WINS),
    ).rejects.toThrow(FinalPhaseAlreadyGeneratedError);
  });
});

describe('final phase with too few qualifiers', () => {
  it('needs at least two qualified players', async () => {
    const { context, bracket } = await startedPools(
      {
        poolPhase: {
          poolSize: 3 as const,
          qualifiersPerPool: 1,
          hasConsolation: false,
          hasMainFullRanking: false,
          hasConsolationFullRanking: false,
        },
      },
      3,
    );
    const pool = (
      await context.repositories.pools.listByBracket(context.tournamentId, bracket.id)
    )[0]!;
    const matches = await context.repositories.matches.listByBracket(
      context.tournamentId,
      bracket.id,
    );
    for (const match of matches) {
      const isPlayer1Stronger =
        pool.playerIds.indexOf(match.player1Id!) < pool.playerIds.indexOf(match.player2Id!);
      await finish(context, match.id, isPlayer1Stronger ? 1 : 2);
    }

    const view = await phaseOf(context, bracket.id);

    expect(view.blockers).toEqual(['NOT_ENOUGH_PLAYERS']);
    await expect(generate(context, bracket.id)).rejects.toThrow(FinalPhaseNotReadyError);
  });
});

describe('pool ties', () => {
  async function poolWithCircularTie() {
    const { context, bracket, players } = await startedPools(
      {
        poolPhase: {
          poolSize: 3 as const,
          qualifiersPerPool: 2,
          hasConsolation: false,
          hasMainFullRanking: false,
          hasConsolationFullRanking: false,
        },
      },
      3,
    );
    const pool = (
      await context.repositories.pools.listByBracket(context.tournamentId, bracket.id)
    )[0]!;
    const matches = await context.repositories.matches.listByBracket(
      context.tournamentId,
      bracket.id,
    );
    for (const match of matches) {
      const gap =
        pool.playerIds.indexOf(match.player2Id!) - pool.playerIds.indexOf(match.player1Id!);
      await finish(context, match.id, gap === 2 ? 2 : 1);
    }
    return { context, bracket, pool, players };
  }

  it('blocks the generation until the referee orders the tied players', async () => {
    const { context, bracket, pool } = await poolWithCircularTie();

    const blocked = await phaseOf(context, bracket.id);
    const resolved = await setPoolTieOrder(
      context.dependencies,
      context.tournamentId,
      bracket.id,
      pool.id,
      [...pool.playerIds].reverse(),
    );

    expect(blocked.blockers).toEqual(['UNRESOLVED_TIES']);
    expect(blocked.pools[0]!.unresolvedTieGroups).toHaveLength(1);
    expect(resolved).toMatchObject({ canGenerate: true, blockers: [] });
    expect(resolved.pools[0]!.tieOrder).toEqual([...pool.playerIds].reverse());
    expect(resolved.pools[0]!.standings.map((standing) => standing.playerId)).toEqual(
      [...pool.playerIds].reverse(),
    );
    await expect(generate(context, bracket.id)).resolves.toMatchObject({ isGenerated: true });
  });

  it('rejects an unknown pool, a stranger and duplicates, and a tie order after generation', async () => {
    const { context, bracket, pool } = await poolWithCircularTie();
    const order = (poolId: string, playerIds: string[]) =>
      setPoolTieOrder(context.dependencies, context.tournamentId, bracket.id, poolId, playerIds);

    await expect(order('unknown', [])).rejects.toThrow(PoolNotFoundError);
    await expect(order(pool.id, ['stranger'])).rejects.toThrow(PoolTieOrderInvalidError);
    await expect(order(pool.id, [pool.playerIds[0]!, pool.playerIds[0]!])).rejects.toThrow(
      PoolTieOrderInvalidError,
    );
    await order(pool.id, [...pool.playerIds]);
    await generate(context, bracket.id);
    await expect(order(pool.id, [...pool.playerIds])).rejects.toThrow(
      FinalPhaseAlreadyGeneratedError,
    );
  });
});

describe('resetFinalPhase', () => {
  it('removes the trees while nothing has been played, then allows a new generation', async () => {
    const { context, bracket } = await startedPools();
    await playPools(context, bracket.id);
    await generate(context, bracket.id);

    const view = await resetFinalPhase(context.dependencies, context.tournamentId, bracket.id);

    expect(view).toMatchObject({ isGenerated: false, canGenerate: true, trees: [] });
    await expect(generate(context, bracket.id)).resolves.toMatchObject({ isGenerated: true });
  });

  it('is refused once a match of the final phase started or was played', async () => {
    const { context, bracket } = await startedPools();
    await playPools(context, bracket.id);
    const [main] = (await generate(context, bracket.id)).trees;
    await assignMatchToTable(
      context.dependencies,
      context.tournamentId,
      main!.nodes[0]!.match.matchId,
      1,
    );

    await expect(
      resetFinalPhase(context.dependencies, context.tournamentId, bracket.id),
    ).rejects.toThrow(FinalPhaseResetRefusedError);
  });

  it('requires a generated final phase of a format that has one', async () => {
    const { context, bracket } = await startedPools();
    const single = await addBracket(context, {
      name: 'Poule unique',
      format: 'POULE_UNIQUE',
      poolPhase: null,
    });

    await expect(
      resetFinalPhase(context.dependencies, context.tournamentId, bracket.id),
    ).rejects.toThrow(FinalPhaseNotGeneratedError);
    await expect(
      resetFinalPhase(context.dependencies, context.tournamentId, single.id),
    ).rejects.toThrow(FinalPhaseNotApplicableError);
  });
});

describe('knockout progression', () => {
  async function generatedTree() {
    const started = await startedPools();
    await playPools(started.context, started.bracket.id);
    const [main] = (await generate(started.context, started.bracket.id)).trees;
    return { ...started, nodes: main!.nodes };
  }

  it('moves winners to the final and losers to the match for third place', async () => {
    const { context, bracket, nodes } = await generatedTree();
    const [semi1, semi2] = nodes;

    await finish(context, semi1!.match.matchId, 1);
    await finish(context, semi2!.match.matchId, 2);

    const final = await treeMatchOf(context, bracket.id, nodes[3]!.key);
    const thirdPlace = await treeMatchOf(context, bracket.id, nodes[2]!.key);
    expect(final).toMatchObject({ status: 'PRET', player1Id: semi1!.match.player1!.id });
    expect(final.player2Id).toBe(semi2!.match.player2!.id);
    expect(thirdPlace).toMatchObject({ status: 'PRET', player1Id: semi1!.match.player2!.id });
  });

  it('asks for confirmation before erasing the later results, then erases them', async () => {
    const { context, bracket, nodes } = await generatedTree();
    await finish(context, nodes[0]!.match.matchId, 1);
    await finish(context, nodes[1]!.match.matchId, 1);
    const final = await treeMatchOf(context, bracket.id, nodes[3]!.key);
    await finish(context, final.id, 1);

    const attempt = correctMatchResult(
      context.dependencies,
      context.tournamentId,
      nodes[0]!.match.matchId,
      PLAYER_2_WINS,
    );
    await expect(attempt).rejects.toThrow(CorrectionNeedsConfirmationError);
    await expect(attempt).rejects.toMatchObject({
      invalidatedMatches: [{ matchId: final.id, label: 'Finale' }],
    });
    await correctMatchResult(
      context.dependencies,
      context.tournamentId,
      nodes[0]!.match.matchId,
      PLAYER_2_WINS,
      true,
    );

    const reopened = await treeMatchOf(context, bracket.id, nodes[3]!.key);
    expect(reopened).toMatchObject({
      status: 'PRET',
      sets: null,
      winnerId: null,
      player1Id: nodes[0]!.match.player2!.id,
    });
  });

  it('corrects a score without any confirmation when the winner does not change', async () => {
    const { context, bracket, nodes } = await generatedTree();
    await finish(context, nodes[0]!.match.matchId, 1);
    await finish(context, nodes[1]!.match.matchId, 1);
    await finish(context, (await treeMatchOf(context, bracket.id, nodes[3]!.key)).id, 1);

    const view = await correctMatchResult(
      context.dependencies,
      context.tournamentId,
      nodes[0]!.match.matchId,
      [
        { player1Points: 11, player2Points: 2 },
        { player1Points: 11, player2Points: 3 },
        { player1Points: 11, player2Points: 4 },
      ],
    );

    expect(view.winnerId).toBe(nodes[0]!.match.player1!.id);
    expect((await treeMatchOf(context, bracket.id, nodes[3]!.key)).status).toBe('TERMINE');
  });

  it('refuses a correction that would change a match already in progress', async () => {
    const { context, bracket, nodes } = await generatedTree();
    await finish(context, nodes[0]!.match.matchId, 1);
    await finish(context, nodes[1]!.match.matchId, 1);
    const final = await treeMatchOf(context, bracket.id, nodes[3]!.key);
    await assignMatchToTable(context.dependencies, context.tournamentId, final.id, 2);

    const attempt = correctMatchResult(
      context.dependencies,
      context.tournamentId,
      nodes[0]!.match.matchId,
      PLAYER_2_WINS,
      true,
    );

    await expect(attempt).rejects.toThrow(CorrectionBlockedError);
    await expect(attempt).rejects.toMatchObject({ blockingMatches: [{ matchId: final.id }] });
  });

  it('awards the later matches of a player who forfeits, as soon as the opponent is known', async () => {
    const { context, bracket, nodes } = await generatedTree();
    const forfeiter = nodes[0]!.match.player1!;
    const opponent = nodes[0]!.match.player2!;

    const change = await changePlayerStatus(
      context.dependencies,
      context.tournamentId,
      forfeiter.id,
      'FORFAIT',
    );

    expect(change.forfeitCascade.awardedMatchCount).toBeGreaterThanOrEqual(1);
    const semi = await treeMatchOf(context, bracket.id, nodes[0]!.key);
    expect(semi).toMatchObject({
      status: 'TERMINE',
      forfeitedPlayerId: forfeiter.id,
      winnerId: opponent.id,
    });
    const final = await treeMatchOf(context, bracket.id, nodes[3]!.key);
    expect(final.player1Id).toBe(opponent.id);
  });

  it('chains forfeits through the tree at generation when a qualified player already forfeited', async () => {
    const { context, bracket, players } = await startedPools();
    await playPools(context, bracket.id);
    await changePlayerStatus(context.dependencies, context.tournamentId, players[0]!.id, 'FORFAIT');

    const [main] = (await generate(context, bracket.id)).trees;

    const semi = main!.nodes.find(
      (node) =>
        node.match.player1?.id === players[0]!.id || node.match.player2?.id === players[0]!.id,
    )!;
    expect(semi.match).toMatchObject({ status: 'TERMINE', forfeitedPlayerId: players[0]!.id });
    expect(main!.nodes.find((node) => node.matchLabel === 'Finale')!.match.player1).not.toBeNull();
  });

  it('declares the forfeit of a tree match like any other match', async () => {
    const { context, bracket, nodes } = await generatedTree();

    await declareMatchForfeit(
      context.dependencies,
      context.tournamentId,
      nodes[1]!.match.matchId,
      nodes[1]!.match.player1!.id,
    );

    const final = await treeMatchOf(context, bracket.id, nodes[3]!.key);
    expect(final.player2Id).toBe(nodes[1]!.match.player2!.id);
  });
});

describe('direct brackets', () => {
  it('generates the tree when the bracket starts, with barrages for 5 players', async () => {
    const context = await createCompetitionContext();
    const bracket = await addBracket(context, {
      name: 'Direct',
      format: 'TABLEAU_DIRECT',
      poolPhase: null,
    });
    await addRegisteredPlayers(context, bracket.id, 5);

    await startBracket(context.dependencies, context.tournamentId, bracket.id);

    const view = await phaseOf(context, bracket.id);
    const [main] = view.trees;
    expect(view).toMatchObject({ isGenerated: true, canGenerate: false, blockers: [] });
    expect(main).toMatchObject({ tree: 'MAIN', entrantCount: 5, hasFullRanking: false });
    expect(main!.nodes.map((node) => [node.matchLabel, node.match.status])).toEqual([
      ['Barrage 1', 'PRET'],
      ['Demi-finale 1', 'EN_ATTENTE'],
      ['Demi-finale 2', 'PRET'],
      ['Finale', 'EN_ATTENTE'],
    ]);
  });

  it('needs at least two present players', async () => {
    const context = await createCompetitionContext();
    const bracket = await addBracket(context, {
      name: 'Direct',
      format: 'TABLEAU_DIRECT',
      poolPhase: null,
    });
    await addRegisteredPlayers(context, bracket.id, 1);

    await expect(
      startBracket(context.dependencies, context.tournamentId, bracket.id),
    ).rejects.toMatchObject({ blockers: ['NOT_ENOUGH_PLAYERS'] });
  });
});

describe('rankings', () => {
  it('ranks every player of a finished tree and the players not qualified', async () => {
    const { context, bracket } = await startedPools({
      poolPhase: {
        poolSize: 4 as const,
        qualifiersPerPool: 2,
        hasConsolation: false,
        hasMainFullRanking: true,
        hasConsolationFullRanking: false,
      },
    });
    await playPools(context, bracket.id);
    const [main] = (await generate(context, bracket.id)).trees;
    const [semi1, semi2] = main!.nodes;
    await finish(context, semi1!.match.matchId, 1);
    await finish(context, semi2!.match.matchId, 1);
    for (const label of ['Finale', 'Places 3 à 4 · Match pour la 3e place']) {
      const node = main!.nodes.find((candidate) => candidate.matchLabel === label)!;
      await finish(context, node.match.matchId, 1);
    }

    const ranking = await getBracketRanking(context.repositories, context.tournamentId, bracket.id);

    expect(ranking.isComplete).toBe(true);
    const [mainSection, eliminated] = ranking.sections;
    expect(mainSection).toMatchObject({ title: 'Tableau principal', isComplete: true });
    expect(mainSection!.entries.map((entry) => [entry.placeFrom, entry.placeTo])).toEqual([
      [1, 1],
      [2, 2],
      [3, 3],
      [4, 4],
    ]);
    expect(eliminated).toMatchObject({ title: 'Non qualifiés', isComplete: true });
    expect(eliminated!.entries).toHaveLength(4);
    expect(eliminated!.entries.every((entry) => entry.placeFrom === 5 && entry.placeTo === 8)).toBe(
      true,
    );
  });

  it('shows a provisional ranking while the tree is in progress and nothing before the launch', async () => {
    const draft = await createCompetitionContext();
    const draftBracket = await addBracket(draft);
    const { context, bracket } = await startedPools();
    await playPools(context, bracket.id);
    const [main] = (await generate(context, bracket.id)).trees;
    await finish(context, main!.nodes[0]!.match.matchId, 1);

    const ranking = await getBracketRanking(context.repositories, context.tournamentId, bracket.id);
    const draftRanking = await getBracketRanking(
      draft.repositories,
      draft.tournamentId,
      draftBracket.id,
    );

    expect(ranking.isComplete).toBe(false);
    expect(ranking.sections[0]).toMatchObject({ isComplete: false });
    expect(draftRanking).toMatchObject({ isComplete: false, sections: [] });
  });

  it('ranks a single pool and shares the places of a tie', async () => {
    const context = await createCompetitionContext();
    const bracket = await addBracket(context, {
      name: 'Poule unique',
      format: 'POULE_UNIQUE',
      poolPhase: null,
    });
    await addRegisteredPlayers(context, bracket.id, 3);
    await generateBracketPools(context.dependencies, context.tournamentId, bracket.id);
    await startBracket(context.dependencies, context.tournamentId, bracket.id);
    const pool = (
      await context.repositories.pools.listByBracket(context.tournamentId, bracket.id)
    )[0]!;
    const matches = await context.repositories.matches.listByBracket(
      context.tournamentId,
      bracket.id,
    );
    for (const match of matches) {
      const gap =
        pool.playerIds.indexOf(match.player2Id!) - pool.playerIds.indexOf(match.player1Id!);
      await finish(context, match.id, gap === 2 ? 2 : 1);
    }

    const ranking = await getBracketRanking(context.repositories, context.tournamentId, bracket.id);

    expect(ranking.sections[0]).toMatchObject({ title: 'Poule', isComplete: false });
    expect(
      ranking.sections[0]!.entries.every((entry) => entry.placeFrom === 1 && entry.placeTo === 3),
    ).toBe(true);
  });

  it('lists the rankings of the started brackets only', async () => {
    const { context, bracket } = await startedPools();
    await addBracket(context, { name: 'Brouillon' });

    const rankings = await getTournamentRankings(context.repositories, context.tournamentId);

    expect(rankings.map((ranking) => ranking.bracketId)).toEqual([bracket.id]);
  });

  it('rejects an unknown bracket', async () => {
    const context = await createCompetitionContext();

    await expect(
      getBracketRanking(context.repositories, context.tournamentId, 'unknown'),
    ).rejects.toThrow(BracketNotFoundError);
  });
});
