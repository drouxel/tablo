import {
  buildPoolMatchSchedule,
  computePoolSizes,
  findPoolMoveRejection,
  generatePools as generatePoolDrafts,
  movePlayerBetweenPools as movePlayerBetweenPoolDrafts,
  orderPlayersBySeed,
  type PoolDraft,
  type RandomNumberSource,
} from '@tablo/domain';
import { PoolMoveRejectedError, PoolsNotGeneratableError, PoolsNotGeneratedError } from '../errors';
import type {
  BracketRecord,
  NewMatch,
  NewPool,
  PlayerRecord,
  CompetitionRepositories,
  PoolRecord,
  TournamentUnitOfWorkPort,
} from '../ports/competition-ports';
import type { RealtimeEventBusPort } from '../../ports/realtime-event-bus.port';
import type { IdGeneratorPort } from '../../tournaments/ports/security-ports';
import { getBracketDetail, type BracketDetail } from './bracket-use-cases';
import { createDirectTree } from './final-phase-use-cases';
import { requireDraftBracket } from './registration-use-cases';

export interface PoolUseCaseDependencies {
  readonly unitOfWork: TournamentUnitOfWorkPort;
  readonly idGenerator: IdGeneratorPort;
  readonly random: RandomNumberSource;
}

export interface StartBracketDependencies {
  readonly unitOfWork: TournamentUnitOfWorkPort;
  readonly eventBus: RealtimeEventBusPort;
  readonly idGenerator: IdGeneratorPort;
  readonly random: RandomNumberSource;
}

const MIN_PLAYERS_FOR_POOLS_THEN_BRACKET = 3;
const MIN_PLAYERS_FOR_SINGLE_POOL = 2;

/**
 * Génère les poules d'un tableau en brouillon à partir des joueurs inscrits au statut `PRESENT`
 * et remplace les poules précédentes. Les matchs de poule sont créés au statut `PRET`.
 */
export function generateBracketPools(
  dependencies: PoolUseCaseDependencies,
  tournamentId: string,
  bracketId: string,
): Promise<BracketDetail> {
  return dependencies.unitOfWork.execute(tournamentId, async (repositories) => {
    const bracket = await requireDraftBracket(repositories, tournamentId, bracketId);
    const players = await repositories.players.listRegisteredInBracket(tournamentId, bracketId);
    const drafts = buildPoolDrafts(bracket, presentPlayers(players), dependencies.random);
    const pools = drafts.map((draft) => toNewPool(draft, dependencies.idGenerator));
    await repositories.pools.replacePools(tournamentId, bracketId, pools);
    return getBracketDetail(repositories, tournamentId, bracketId);
  });
}

/**
 * Déplace un joueur vers une autre poule d'un tableau en brouillon et recalcule les matchs des deux
 * poules concernées. Lève `PoolMoveRejectedError` si le déplacement est impossible.
 */
export function movePlayerBetweenBracketPools(
  dependencies: Pick<PoolUseCaseDependencies, 'unitOfWork' | 'idGenerator'>,
  tournamentId: string,
  bracketId: string,
  playerId: string,
  targetPoolId: string,
): Promise<BracketDetail> {
  return dependencies.unitOfWork.execute(tournamentId, async (repositories) => {
    await requireDraftBracket(repositories, tournamentId, bracketId);
    const pools = await repositories.pools.listByBracket(tournamentId, bracketId);
    const players = await repositories.players.listRegisteredInBracket(tournamentId, bracketId);
    const adjustedDrafts = adjustPools(pools, players, playerId, targetPoolId);
    const updates = changedPools(pools, adjustedDrafts).map((draft) => ({
      poolId: draft.id,
      playerIds: draft.playerIds,
      matches: buildMatches(draft.id, draft.playerIds, dependencies.idGenerator),
    }));
    await repositories.pools.replacePoolContents(tournamentId, bracketId, updates);
    return getBracketDetail(repositories, tournamentId, bracketId);
  });
}

/**
 * Lance un tableau : les poules générées sont validées et figées ; un tableau direct génère son
 * arbre à partir des joueurs présents inscrits. Le tableau passe à `ACTIF`.
 */
export async function startBracket(
  dependencies: StartBracketDependencies,
  tournamentId: string,
  bracketId: string,
): Promise<BracketDetail> {
  const detail = await dependencies.unitOfWork.execute(tournamentId, async (repositories) => {
    const bracket = await requireDraftBracket(repositories, tournamentId, bracketId);
    if (bracket.format === 'TABLEAU_DIRECT') {
      await startDirectBracket(dependencies, repositories, tournamentId, bracket);
    } else {
      await startPoolBracket(repositories, tournamentId, bracket);
    }
    return getBracketDetail(repositories, tournamentId, bracketId);
  });
  dependencies.eventBus.publish(tournamentId, {
    type: 'bracket-changed',
    audience: 'PUBLIC',
    data: { bracketId },
  });
  return detail;
}

async function startPoolBracket(
  repositories: CompetitionRepositories,
  tournamentId: string,
  bracket: BracketRecord,
): Promise<void> {
  assertFormatHasPools(bracket);
  const pools = await repositories.pools.listByBracket(tournamentId, bracket.id);
  if (pools.length === 0) {
    throw new PoolsNotGeneratedError();
  }
  await repositories.brackets.updateStatus(tournamentId, bracket.id, 'ACTIF');
}

async function startDirectBracket(
  dependencies: StartBracketDependencies,
  repositories: CompetitionRepositories,
  tournamentId: string,
  bracket: BracketRecord,
): Promise<void> {
  const players = presentPlayers(
    await repositories.players.listRegisteredInBracket(tournamentId, bracket.id),
  );
  const seededPlayerIds = orderPlayersBySeed(
    players.map((player) => ({ id: player.id, rating: player.rating })),
    dependencies.random,
  );
  await repositories.brackets.updateStatus(tournamentId, bracket.id, 'ACTIF');
  await createDirectTree(
    repositories,
    dependencies.idGenerator,
    tournamentId,
    bracket,
    seededPlayerIds,
  );
}

interface IdentifiedPoolDraft extends PoolDraft {
  readonly id: string;
}

function presentPlayers(players: readonly PlayerRecord[]): PlayerRecord[] {
  return players.filter((player) => player.globalStatus === 'PRESENT');
}

function buildPoolDrafts(
  bracket: BracketRecord,
  players: readonly PlayerRecord[],
  random: RandomNumberSource,
): PoolDraft[] {
  assertFormatHasPools(bracket);
  const seedablePlayers = players.map((player) => ({ id: player.id, rating: player.rating }));
  if (bracket.poolPhase === null) {
    assertEnoughPlayers(players.length, MIN_PLAYERS_FOR_SINGLE_POOL);
    return [{ name: 'A', playerIds: orderPlayersBySeed(seedablePlayers, random) }];
  }
  assertEnoughPlayers(players.length, MIN_PLAYERS_FOR_POOLS_THEN_BRACKET);
  const { poolSize } = bracket.poolPhase;
  if (computePoolSizes(players.length, poolSize) === null) {
    throw new PoolsNotGeneratableError('NO_VALID_POOL_DISTRIBUTION');
  }
  return generatePoolDrafts(seedablePlayers, poolSize, random);
}

function assertFormatHasPools(bracket: BracketRecord): void {
  if (bracket.format === 'TABLEAU_DIRECT') {
    throw new PoolsNotGeneratableError('FORMAT_HAS_NO_POOLS');
  }
}

function assertEnoughPlayers(playerCount: number, minimum: number): void {
  if (playerCount < minimum) {
    throw new PoolsNotGeneratableError('NOT_ENOUGH_PLAYERS');
  }
}

function toNewPool(draft: PoolDraft, idGenerator: IdGeneratorPort): NewPool {
  const poolId = idGenerator.generate();
  return {
    id: poolId,
    name: draft.name,
    playerIds: draft.playerIds,
    matches: buildMatches(poolId, draft.playerIds, idGenerator),
  };
}

function buildMatches(
  poolId: string,
  playerIds: readonly string[],
  idGenerator: IdGeneratorPort,
): NewMatch[] {
  return buildPoolMatchSchedule(playerIds).map((fixture, index) => ({
    id: idGenerator.generate(),
    poolId,
    position: index + 1,
    player1Id: fixture.player1Id,
    player2Id: fixture.player2Id,
  }));
}

function adjustPools(
  pools: readonly PoolRecord[],
  players: readonly PlayerRecord[],
  playerId: string,
  targetPoolId: string,
): IdentifiedPoolDraft[] {
  const targetPoolName = pools.find((pool) => pool.id === targetPoolId)?.name ?? '';
  const drafts = pools.map((pool) => ({ name: pool.name, playerIds: pool.playerIds }));
  const rejection = findPoolMoveRejection(drafts, playerId, targetPoolName);
  if (rejection !== null) {
    throw new PoolMoveRejectedError(rejection);
  }
  const adjusted = movePlayerBetweenPoolDrafts(
    drafts,
    playerId,
    targetPoolName,
    seedOrderOf(pools, players),
  );
  return adjusted.map((draft, index) => ({ ...draft, id: (pools[index] as PoolRecord).id }));
}

function seedOrderOf(pools: readonly PoolRecord[], players: readonly PlayerRecord[]): string[] {
  const ratingOf = (playerId: string) =>
    players.find((player) => player.id === playerId)?.rating ?? 0;
  return pools
    .flatMap((pool) => pool.playerIds)
    .sort((first, second) => ratingOf(second) - ratingOf(first));
}

function changedPools(
  pools: readonly PoolRecord[],
  adjustedDrafts: readonly IdentifiedPoolDraft[],
): IdentifiedPoolDraft[] {
  return adjustedDrafts.filter((draft) => {
    const previous = pools.find((pool) => pool.id === draft.id);
    return previous?.playerIds.join('|') !== draft.playerIds.join('|');
  });
}
