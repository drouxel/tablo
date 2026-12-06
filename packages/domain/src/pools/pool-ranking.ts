import type { PoolMatchResult } from './pool-match-result';
import {
  computePlayerStatistics,
  requireStatistics,
  type PlayerPoolStatistics,
} from './pool-statistics';
import {
  GLOBAL_TIE_BREAKERS,
  SUB_GROUP_TIE_BREAKERS,
  compareByTieBreakers,
  type TieBreaker,
} from './pool-tie-breakers';

export interface RankPoolInput {
  readonly playerIds: readonly string[];
  readonly matches: readonly PoolMatchResult[];
  /** Ordre choisi par le juge-arbitre pour départager des joueurs à égalité parfaite. */
  readonly manualTieOrder?: readonly string[];
}

export interface PoolStanding extends PlayerPoolStatistics {
  readonly rank: number;
  readonly isTieUnresolved: boolean;
}

export interface PoolRanking {
  readonly standings: readonly PoolStanding[];
  readonly unresolvedTies: readonly (readonly string[])[];
  readonly isPoolComplete: boolean;
}

interface EquivalenceClass {
  readonly playerIds: readonly string[];
  readonly isUnresolved: boolean;
}

/**
 * Classe une poule : points de match, puis départage des égalités par goal-average particulier
 * (récursif sur les sous-groupes restants), puis goal-average général. Une égalité parfaite est
 * signalée dans `unresolvedTies` jusqu'à ce que `manualTieOrder` la tranche. Sur une poule
 * incomplète, le classement et ses égalités sont provisoires.
 */
export function rankPool(input: RankPoolInput): PoolRanking {
  const poolStatistics = computePlayerStatistics(input.playerIds, input.matches);
  const equivalenceClasses = partitionByMatchPoints(input.playerIds, poolStatistics)
    .flatMap((group) => resolveTiedGroup(group, input.matches, poolStatistics))
    .map((playerIds) => applyManualTieOrder(playerIds, input.manualTieOrder ?? []));
  return {
    standings: buildStandings(equivalenceClasses, poolStatistics),
    unresolvedTies: equivalenceClasses
      .filter((equivalenceClass) => equivalenceClass.isUnresolved)
      .map((equivalenceClass) => equivalenceClass.playerIds),
    isPoolComplete: isEveryPairPlayed(input.playerIds, input.matches),
  };
}

/**
 * Départage un groupe de joueurs à égalité de points. Le goal-average particulier classe le groupe
 * en classes d'équivalence ; chaque classe plus petite que le groupe est départagée en relançant la
 * procédure sur elle seule. Sans progrès, le goal-average général s'applique.
 */
export function resolveTiedGroup(
  group: readonly string[],
  matches: readonly PoolMatchResult[],
  poolStatistics: ReadonlyMap<string, PlayerPoolStatistics>,
): string[][] {
  if (group.length <= 1) {
    return [[...group]];
  }
  const context = {
    subGroupStatistics: computePlayerStatistics(group, matches),
    poolStatistics,
  };
  const subGroupClasses = partitionByTieBreakers(group, SUB_GROUP_TIE_BREAKERS, context);
  if (subGroupClasses.length > 1) {
    return subGroupClasses.flatMap((subGroupClass) =>
      resolveTiedGroup(subGroupClass, matches, poolStatistics),
    );
  }
  return partitionByTieBreakers(group, GLOBAL_TIE_BREAKERS, context);
}

function partitionByMatchPoints(
  playerIds: readonly string[],
  statistics: ReadonlyMap<string, PlayerPoolStatistics>,
): string[][] {
  const matchPointsOf = (playerId: string) => requireStatistics(statistics, playerId).matchPoints;
  const sortedPlayerIds = [...playerIds].sort(
    (first, second) => matchPointsOf(second) - matchPointsOf(first),
  );
  return groupConsecutive(
    sortedPlayerIds,
    (first, second) => matchPointsOf(first) === matchPointsOf(second),
  );
}

function partitionByTieBreakers(
  group: readonly string[],
  tieBreakers: readonly TieBreaker[],
  context: Parameters<typeof compareByTieBreakers>[3],
): string[][] {
  const sortedPlayerIds = [...group].sort((first, second) =>
    compareByTieBreakers(tieBreakers, second, first, context),
  );
  return groupConsecutive(
    sortedPlayerIds,
    (first, second) => compareByTieBreakers(tieBreakers, first, second, context) === 0,
  );
}

function groupConsecutive(
  playerIds: readonly string[],
  areEquivalent: (first: string, second: string) => boolean,
): string[][] {
  const groups: string[][] = [];
  for (const playerId of playerIds) {
    const currentGroup = groups.at(-1);
    const previousPlayerId = currentGroup?.at(-1);
    if (
      currentGroup !== undefined &&
      previousPlayerId !== undefined &&
      areEquivalent(previousPlayerId, playerId)
    ) {
      currentGroup.push(playerId);
    } else {
      groups.push([playerId]);
    }
  }
  return groups;
}

function applyManualTieOrder(
  tiedPlayerIds: readonly string[],
  manualTieOrder: readonly string[],
): EquivalenceClass {
  if (tiedPlayerIds.length === 1) {
    return { playerIds: tiedPlayerIds, isUnresolved: false };
  }
  const isFullyOrderedManually = tiedPlayerIds.every((playerId) =>
    manualTieOrder.includes(playerId),
  );
  if (!isFullyOrderedManually) {
    return { playerIds: tiedPlayerIds, isUnresolved: true };
  }
  const orderedPlayerIds = [...tiedPlayerIds].sort(
    (first, second) => manualTieOrder.indexOf(first) - manualTieOrder.indexOf(second),
  );
  return { playerIds: orderedPlayerIds, isUnresolved: false };
}

function buildStandings(
  equivalenceClasses: readonly EquivalenceClass[],
  statistics: ReadonlyMap<string, PlayerPoolStatistics>,
): PoolStanding[] {
  const standings: PoolStanding[] = [];
  for (const equivalenceClass of equivalenceClasses) {
    const sharedRank = standings.length + 1;
    equivalenceClass.playerIds.forEach((playerId, indexInClass) => {
      standings.push({
        ...requireStatistics(statistics, playerId),
        rank: equivalenceClass.isUnresolved ? sharedRank : sharedRank + indexInClass,
        isTieUnresolved: equivalenceClass.isUnresolved,
      });
    });
  }
  return standings;
}

function isEveryPairPlayed(
  playerIds: readonly string[],
  matches: readonly PoolMatchResult[],
): boolean {
  const expectedPairCount = (playerIds.length * (playerIds.length - 1)) / 2;
  const playedPairs = new Set(
    matches
      .filter((match) => playerIds.includes(match.player1Id) && playerIds.includes(match.player2Id))
      .map((match) => [match.player1Id, match.player2Id].sort(compareText).join('|')),
  );
  return playedPairs.size === expectedPairCount;
}

function compareText(first: string, second: string): number {
  return first.localeCompare(second);
}
