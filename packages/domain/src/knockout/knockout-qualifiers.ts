import type { PoolStanding } from '../pools/pool-ranking';
import { compareRatios, createRatio } from '../pools/ratio';
import type { KnockoutEntrant } from './knockout-types';

export interface PoolStandingsInput {
  readonly poolId: string;
  readonly standings: readonly PoolStanding[];
}

export interface KnockoutQualifiers {
  readonly main: KnockoutEntrant[];
  readonly consolation: KnockoutEntrant[];
}

interface RankedEntry {
  readonly entrant: KnockoutEntrant;
  readonly poolIndex: number;
  readonly poolRank: number;
  readonly standing: PoolStanding;
}

/**
 * Sépare les qualifiés de chaque poule (principal) des autres (consolante) et renvoie chaque liste
 * en ordre de tête de série global : rang dans la poule, puis ratios victoires, manches, points.
 */
export function selectKnockoutQualifiers(
  pools: readonly PoolStandingsInput[],
  qualifiersPerPool: number,
): KnockoutQualifiers {
  const entries = pools.flatMap((pool, poolIndex) =>
    pool.standings.map((standing, poolRank): RankedEntry => ({
      entrant: { playerId: standing.playerId, poolId: pool.poolId },
      poolIndex,
      poolRank,
      standing,
    })),
  );
  const sortedEntries = [...entries].sort(compareEntries);
  return {
    main: sortedEntries.filter((entry) => entry.poolRank < qualifiersPerPool).map(toEntrant),
    consolation: sortedEntries
      .filter((entry) => entry.poolRank >= qualifiersPerPool)
      .map(toEntrant),
  };
}

function toEntrant(entry: RankedEntry): KnockoutEntrant {
  return entry.entrant;
}

function compareEntries(first: RankedEntry, second: RankedEntry): number {
  return (
    first.poolRank - second.poolRank ||
    comparePerformance(second.standing, first.standing) ||
    first.poolIndex - second.poolIndex
  );
}

function comparePerformance(first: PoolStanding, second: PoolStanding): number {
  return (
    compareRatios(
      createRatio(first.wins, first.matchesPlayed),
      createRatio(second.wins, second.matchesPlayed),
    ) ||
    compareRatios(
      createRatio(first.setsWon, first.setsLost),
      createRatio(second.setsWon, second.setsLost),
    ) ||
    compareRatios(
      createRatio(first.pointsScored, first.pointsConceded),
      createRatio(second.pointsScored, second.pointsConceded),
    )
  );
}
