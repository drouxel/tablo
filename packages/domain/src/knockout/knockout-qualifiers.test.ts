import { describe, expect, it } from 'vitest';
import type { PoolStanding } from '../pools/pool-ranking';
import { selectKnockoutQualifiers, type PoolStandingsInput } from './knockout-qualifiers';

interface StandingFigures {
  readonly wins: number;
  readonly played: number;
  readonly sets?: readonly [number, number];
  readonly points?: readonly [number, number];
}

function standing(playerId: string, rank: number, figures: StandingFigures): PoolStanding {
  const [setsWon, setsLost] = figures.sets ?? [0, 0];
  const [pointsScored, pointsConceded] = figures.points ?? [0, 0];
  return {
    playerId,
    rank,
    isTieUnresolved: false,
    matchPoints: 0,
    matchesPlayed: figures.played,
    wins: figures.wins,
    losses: figures.played - figures.wins,
    forfeits: 0,
    setsWon,
    setsLost,
    pointsScored,
    pointsConceded,
  };
}

const idsOf = (entrants: readonly { playerId: string }[]) =>
  entrants.map((entrant) => entrant.playerId);

describe('selectKnockoutQualifiers', () => {
  const pools: PoolStandingsInput[] = [
    {
      poolId: 'A',
      standings: [
        standing('a1', 1, { wins: 2, played: 2, sets: [6, 2], points: [60, 40] }),
        standing('a2', 2, { wins: 1, played: 2 }),
        standing('a3', 3, { wins: 0, played: 2 }),
      ],
    },
    {
      poolId: 'B',
      standings: [
        standing('b1', 1, { wins: 3, played: 3 }),
        standing('b2', 2, { wins: 2, played: 3 }),
        standing('b3', 3, { wins: 1, played: 3 }),
        standing('b4', 4, { wins: 0, played: 3 }),
      ],
    },
  ];

  it('orders qualifiers by pool rank then by performance, and sends the rest to consolation', () => {
    const { main, consolation } = selectKnockoutQualifiers(pools, 2);

    expect(idsOf(main)).toEqual(['a1', 'b1', 'b2', 'a2']);
    expect(idsOf(consolation)).toEqual(['b3', 'a3', 'b4']);
    expect(main[0]).toEqual({ playerId: 'a1', poolId: 'A' });
  });

  it('compares win ratios by cross product, with 0/0 equal to zero', () => {
    const { main } = selectKnockoutQualifiers(
      [
        { poolId: 'A', standings: [standing('a1', 1, { wins: 1, played: 3 })] },
        { poolId: 'B', standings: [standing('b1', 1, { wins: 1, played: 2 })] },
        { poolId: 'C', standings: [standing('c1', 1, { wins: 0, played: 0 })] },
      ],
      1,
    );
    expect(idsOf(main)).toEqual(['b1', 'a1', 'c1']);
  });

  it('falls back on set ratio, point ratio, then pool order', () => {
    const base = { wins: 1, played: 2 };
    const { main } = selectKnockoutQualifiers(
      [
        {
          poolId: 'A',
          standings: [standing('a1', 1, { ...base, sets: [3, 3], points: [30, 30] })],
        },
        {
          poolId: 'B',
          standings: [standing('b1', 1, { ...base, sets: [4, 2], points: [10, 30] })],
        },
        {
          poolId: 'C',
          standings: [standing('c1', 1, { ...base, sets: [3, 3], points: [40, 30] })],
        },
        {
          poolId: 'D',
          standings: [standing('d1', 1, { ...base, sets: [3, 3], points: [30, 30] })],
        },
      ],
      1,
    );
    expect(idsOf(main)).toEqual(['b1', 'c1', 'a1', 'd1']);
  });

  it('is deterministic and handles pools smaller than the quota', () => {
    const first = selectKnockoutQualifiers(pools, 4);
    expect(selectKnockoutQualifiers(pools, 4)).toEqual(first);
    expect(idsOf(first.main)).toEqual(['a1', 'b1', 'b2', 'a2', 'b3', 'a3', 'b4']);
    expect(first.consolation).toEqual([]);
  });
});
