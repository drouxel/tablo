import {
  arrangeKnockoutEntrants,
  selectKnockoutQualifiers,
  type KnockoutEntrant,
  type PoolRanking,
} from '@tablo/domain';
import type { ClockPort } from '../../ports/clock.port';
import type { RealtimeEventBusPort } from '../../ports/realtime-event-bus.port';
import type { IdGeneratorPort } from '../../tournaments/ports/security-ports';
import {
  BracketNotFoundError,
  FinalPhaseAlreadyGeneratedError,
  FinalPhaseNotApplicableError,
  FinalPhaseNotGeneratedError,
  FinalPhaseNotReadyError,
  FinalPhaseResetRefusedError,
  PoolNotFoundError,
  PoolTieOrderInvalidError,
  type FinalPhaseBlocker,
} from '../errors';
import { loadMatchViewContext, type MatchViewContext } from '../match-views';
import { rankPoolOfBracket, toPoolRankingView, type PoolRankingView } from '../pool-rankings';
import type {
  BracketRecord,
  CompetitionRepositories,
  MatchRecord,
  PoolRecord,
  TournamentUnitOfWorkPort,
} from '../ports/competition-ports';
import { createKnockoutTree, saveKnockoutEntrants } from './final-phase-generation';
import { toBracketTreeView, type BracketTreeView } from './final-phase-views';
import { synchronizeKnockoutTrees } from './knockout-propagation';
import { loadTreeStates, type KnockoutTree } from './knockout-trees';
import {
  bracketChangedNotification,
  publishAll,
  roomChangedNotification,
} from './match-notifications';

export interface FinalPhaseDependencies {
  readonly unitOfWork: TournamentUnitOfWorkPort;
  readonly idGenerator: IdGeneratorPort;
  readonly eventBus: RealtimeEventBusPort;
  readonly clock: ClockPort;
}

export interface FinalPhaseView {
  readonly isGenerated: boolean;
  readonly canGenerate: boolean;
  readonly blockers: readonly FinalPhaseBlocker[];
  readonly pools: readonly PoolRankingView[];
  readonly trees: readonly BracketTreeView[];
}

const MIN_ENTRANTS_PER_TREE = 2;

/** État de la phase finale d'un tableau : classements de poule, blocages éventuels, arbres générés. */
export async function getFinalPhase(
  repositories: CompetitionRepositories,
  tournamentId: string,
  bracketId: string,
): Promise<FinalPhaseView> {
  const context = await loadMatchViewContext(repositories, tournamentId);
  const bracket = requireBracketIn(context, bracketId);
  const pools = await repositories.pools.listByBracket(tournamentId, bracketId);
  const matches = await repositories.matches.listByBracket(tournamentId, bracketId);
  const trees = (await loadTreeStates(repositories, tournamentId, bracket)).map((tree) =>
    toBracketTreeView(tree, context),
  );
  const blockers = findBlockers(bracket, pools, matches);
  const isGenerated = trees.length > 0;
  return {
    isGenerated,
    canGenerate: bracket.format === 'POULES_PUIS_TABLEAU' && !isGenerated && blockers.length === 0,
    blockers: bracket.format === 'POULES_PUIS_TABLEAU' && !isGenerated ? blockers : [],
    pools: pools.map((pool) => toPoolRankingView(pool, rankPoolOfBracket(pool, matches), context)),
    trees,
  };
}

/** Génère les arbres Principal (et Consolante) d'un tableau à poules terminées, sans égalité à trancher. */
export async function generateFinalPhase(
  dependencies: FinalPhaseDependencies,
  tournamentId: string,
  bracketId: string,
): Promise<FinalPhaseView> {
  const view = await dependencies.unitOfWork.execute(tournamentId, async (repositories) => {
    const bracket = await requireBracket(repositories, tournamentId, bracketId);
    if (bracket.format !== 'POULES_PUIS_TABLEAU') {
      throw new FinalPhaseNotApplicableError();
    }
    const pools = await repositories.pools.listByBracket(tournamentId, bracketId);
    const matches = await repositories.matches.listByBracket(tournamentId, bracketId);
    if (matches.some((match) => match.phase !== 'POOL')) {
      throw new FinalPhaseAlreadyGeneratedError();
    }
    const blockers = findBlockers(bracket, pools, matches);
    if (blockers.length > 0) {
      throw new FinalPhaseNotReadyError(blockers);
    }
    const entrantsByTree = selectEntrants(bracket, pools, matches);
    await createTrees(dependencies, repositories, tournamentId, bracket, entrantsByTree);
    await synchronizeKnockoutTrees(
      { repositories, tournamentId, now: dependencies.clock.now() },
      bracket,
    );
    return getFinalPhase(repositories, tournamentId, bracketId);
  });
  announceFinalPhaseChange(dependencies, tournamentId, bracketId);
  return view;
}

/** Annule la phase finale tant qu'aucun de ses matchs n'a été joué (les forfaits automatiques ne comptent pas). */
export async function resetFinalPhase(
  dependencies: FinalPhaseDependencies,
  tournamentId: string,
  bracketId: string,
): Promise<FinalPhaseView> {
  const view = await dependencies.unitOfWork.execute(tournamentId, async (repositories) => {
    const bracket = await requireBracket(repositories, tournamentId, bracketId);
    if (bracket.format !== 'POULES_PUIS_TABLEAU') {
      throw new FinalPhaseNotApplicableError();
    }
    const treeMatches = (await repositories.matches.listByBracket(tournamentId, bracketId)).filter(
      (match) => match.phase !== 'POOL',
    );
    if (treeMatches.length === 0) {
      throw new FinalPhaseNotGeneratedError();
    }
    if (treeMatches.some(isStartedOrPlayed)) {
      throw new FinalPhaseResetRefusedError();
    }
    await repositories.matches.deleteTreeMatches(tournamentId, bracketId);
    await repositories.knockoutEntrants.replace(tournamentId, bracketId, []);
    return getFinalPhase(repositories, tournamentId, bracketId);
  });
  announceFinalPhaseChange(dependencies, tournamentId, bracketId);
  return view;
}

/** Enregistre l'ordre choisi par le juge-arbitre pour départager des joueurs à égalité parfaite dans une poule. */
export async function setPoolTieOrder(
  dependencies: FinalPhaseDependencies,
  tournamentId: string,
  bracketId: string,
  poolId: string,
  playerIds: readonly string[],
): Promise<FinalPhaseView> {
  const view = await dependencies.unitOfWork.execute(tournamentId, async (repositories) => {
    await requireBracket(repositories, tournamentId, bracketId);
    const pools = await repositories.pools.listByBracket(tournamentId, bracketId);
    const pool = pools.find((candidate) => candidate.id === poolId);
    if (pool === undefined) {
      throw new PoolNotFoundError(poolId);
    }
    assertTieOrderIsValid(pool, playerIds);
    const matches = await repositories.matches.listByBracket(tournamentId, bracketId);
    if (matches.some((match) => match.phase !== 'POOL')) {
      throw new FinalPhaseAlreadyGeneratedError();
    }
    await repositories.pools.setTieOrder(tournamentId, poolId, playerIds);
    return getFinalPhase(repositories, tournamentId, bracketId);
  });
  announceFinalPhaseChange(dependencies, tournamentId, bracketId);
  return view;
}

/** Crée l'arbre d'un tableau direct au lancement : tous les joueurs présents inscrits, par tête de série. */
export async function createDirectTree(
  repositories: CompetitionRepositories,
  idGenerator: IdGeneratorPort,
  tournamentId: string,
  bracket: BracketRecord,
  seededPlayerIds: readonly string[],
): Promise<void> {
  if (seededPlayerIds.length < MIN_ENTRANTS_PER_TREE) {
    throw new FinalPhaseNotReadyError(['NOT_ENOUGH_PLAYERS']);
  }
  const entrants = seededPlayerIds.map((playerId): KnockoutEntrant => ({ playerId, poolId: null }));
  await createKnockoutTree(repositories, idGenerator, tournamentId, bracket, 'MAIN', entrants);
  await saveKnockoutEntrants(repositories, tournamentId, bracket.id, new Map([['MAIN', entrants]]));
}

function findBlockers(
  bracket: BracketRecord,
  pools: readonly PoolRecord[],
  matches: readonly MatchRecord[],
): FinalPhaseBlocker[] {
  const poolMatches = matches.filter((match) => match.phase === 'POOL');
  const isPoolPhaseFinished =
    bracket.status === 'ACTIF' &&
    poolMatches.length > 0 &&
    poolMatches.every((match) => match.status === 'TERMINE');
  if (!isPoolPhaseFinished) {
    return ['POOLS_NOT_FINISHED'];
  }
  const rankings = pools.map((pool) => rankPoolOfBracket(pool, matches));
  const blockers: FinalPhaseBlocker[] = [];
  if (rankings.some((ranking) => ranking.unresolvedTies.length > 0)) {
    blockers.push('UNRESOLVED_TIES');
  }
  if (countMainEntrants(bracket, pools) < MIN_ENTRANTS_PER_TREE) {
    blockers.push('NOT_ENOUGH_PLAYERS');
  }
  return blockers;
}

function countMainEntrants(bracket: BracketRecord, pools: readonly PoolRecord[]): number {
  const qualifiersPerPool = bracket.poolPhase?.qualifiersPerPool ?? 0;
  return pools.reduce(
    (total, pool) => total + Math.min(qualifiersPerPool, pool.playerIds.length),
    0,
  );
}

function selectEntrants(
  bracket: BracketRecord,
  pools: readonly PoolRecord[],
  matches: readonly MatchRecord[],
): Map<KnockoutTree, KnockoutEntrant[]> {
  const settings = bracket.poolPhase as NonNullable<BracketRecord['poolPhase']>;
  const rankings: { pool: PoolRecord; ranking: PoolRanking }[] = pools.map((pool) => ({
    pool,
    ranking: rankPoolOfBracket(pool, matches),
  }));
  const qualification = selectKnockoutQualifiers(
    rankings.map(({ pool, ranking }) => ({ poolId: pool.id, standings: ranking.standings })),
    settings.qualifiersPerPool,
  );
  const entrantsByTree = new Map<KnockoutTree, KnockoutEntrant[]>([
    ['MAIN', arrangeKnockoutEntrants(qualification.main)],
  ]);
  if (settings.hasConsolation && qualification.consolation.length >= MIN_ENTRANTS_PER_TREE) {
    entrantsByTree.set('CONSOLATION', arrangeKnockoutEntrants(qualification.consolation));
  }
  return entrantsByTree;
}

async function createTrees(
  dependencies: FinalPhaseDependencies,
  repositories: CompetitionRepositories,
  tournamentId: string,
  bracket: BracketRecord,
  entrantsByTree: ReadonlyMap<KnockoutTree, readonly KnockoutEntrant[]>,
): Promise<void> {
  for (const [tree, entrants] of entrantsByTree) {
    await createKnockoutTree(
      repositories,
      dependencies.idGenerator,
      tournamentId,
      bracket,
      tree,
      entrants,
    );
  }
  await saveKnockoutEntrants(repositories, tournamentId, bracket.id, entrantsByTree);
}

function assertTieOrderIsValid(pool: PoolRecord, playerIds: readonly string[]): void {
  const isEveryPlayerInPool = playerIds.every((playerId) => pool.playerIds.includes(playerId));
  if (!isEveryPlayerInPool || new Set(playerIds).size !== playerIds.length) {
    throw new PoolTieOrderInvalidError();
  }
}

function isStartedOrPlayed(match: MatchRecord): boolean {
  return (
    match.status === 'EN_COURS' ||
    match.status === 'A_VALIDER' ||
    (match.status === 'TERMINE' && match.forfeitedPlayerId === null)
  );
}

function announceFinalPhaseChange(
  dependencies: FinalPhaseDependencies,
  tournamentId: string,
  bracketId: string,
): void {
  publishAll(dependencies.eventBus, tournamentId, [
    bracketChangedNotification(bracketId),
    roomChangedNotification(),
  ]);
}

async function requireBracket(
  repositories: CompetitionRepositories,
  tournamentId: string,
  bracketId: string,
): Promise<BracketRecord> {
  const bracket = await repositories.brackets.findById(tournamentId, bracketId);
  if (bracket === undefined) {
    throw new BracketNotFoundError(bracketId);
  }
  return bracket;
}

function requireBracketIn(context: MatchViewContext, bracketId: string): BracketRecord {
  const bracket = context.brackets.get(bracketId);
  if (bracket === undefined) {
    throw new BracketNotFoundError(bracketId);
  }
  return bracket;
}
