import { describe, expect, it } from 'vitest';
import {
  PoolGenerationError,
  distributeInSerpentine,
  generatePools,
  movePlayerBetweenPools,
  orderPlayersBySeed,
  poolNameFromIndex,
  type PoolDraft,
} from './pool-seeding';
import { createDeterministicRandom } from './test-support/pool-match-builders';

const compareText = (first: string, second: string) => first.localeCompare(second);

const captureError = (action: () => void): unknown => {
  try {
    action();
  } catch (error) {
    return error;
  }
  return undefined;
};

const ids = (count: number) => Array.from({ length: count }, (_unused, index) => String(index + 1));

describe('orderPlayersBySeed', () => {
  it('orders players by decreasing rating and ranks a missing rating as 0', () => {
    const order = orderPlayersBySeed(
      [
        { id: 'low', rating: 10 },
        { id: 'none' },
        { id: 'high', rating: 1790 },
        { id: 'mid', rating: 500 },
      ],
      createDeterministicRandom(1),
    );

    expect(order).toEqual(['high', 'mid', 'low', 'none']);
  });

  it('orders players at random when no rating is given', () => {
    const players = ids(6).map((id) => ({ id }));

    const withNoSwap = orderPlayersBySeed(players, () => 0.999);
    const withRotation = orderPlayersBySeed(players, () => 0);

    expect(withNoSwap).toEqual(ids(6));
    expect(withRotation).not.toEqual(withNoSwap);
    expect([...withRotation].sort(compareText)).toEqual(ids(6));
  });

  it('gives the same order for the same random sequence', () => {
    const players = ids(8).map((id) => ({ id }));

    expect(orderPlayersBySeed(players, createDeterministicRandom(42))).toEqual(
      orderPlayersBySeed(players, createDeterministicRandom(42)),
    );
  });
});

describe('distributeInSerpentine', () => {
  it('distributes 9 seeds in three pools as 1-6-7, 2-5-8, 3-4-9', () => {
    expect(distributeInSerpentine(ids(9), [3, 3, 3])).toEqual([
      ['1', '6', '7'],
      ['2', '5', '8'],
      ['3', '4', '9'],
    ]);
  });

  it('fills the larger first pool with the last seed and skips full pools', () => {
    expect(distributeInSerpentine(ids(10), [4, 3, 3])).toEqual([
      ['1', '6', '7', '10'],
      ['2', '5', '8'],
      ['3', '4', '9'],
    ]);
    expect(distributeInSerpentine(ids(7), [4, 3])).toEqual([
      ['1', '4', '5', '7'],
      ['2', '3', '6'],
    ]);
  });
});

describe('generatePools', () => {
  const tenRatedPlayers = ids(10).map((id) => ({ id, rating: 1100 - Number(id) * 100 }));

  it('creates 3 pools for 10 players with a target of 3, heads of series in pools A, B and C', () => {
    const pools = generatePools(tenRatedPlayers, 3, createDeterministicRandom(7));

    expect(pools.map((pool) => pool.name)).toEqual(['A', 'B', 'C']);
    expect(pools.map((pool) => pool.playerIds.length)).toEqual([4, 3, 3]);
    expect(pools.map((pool) => pool.playerIds[0])).toEqual(['1', '2', '3']);
    expect(pools.flatMap((pool) => pool.playerIds).sort(compareText)).toEqual(
      [...ids(10)].sort(compareText),
    );
  });

  it('refuses a player count that cannot be split into pools of 3 or 4', () => {
    expect(() =>
      generatePools(
        ids(5).map((id) => ({ id })),
        3,
        Math.random,
      ),
    ).toThrow(PoolGenerationError);
  });
});

describe('poolNameFromIndex', () => {
  it.each([
    [0, 'A'],
    [1, 'B'],
    [25, 'Z'],
    [26, 'AA'],
    [27, 'AB'],
    [51, 'AZ'],
    [52, 'BA'],
    [701, 'ZZ'],
    [702, 'AAA'],
  ])('names pool %i %s', (poolIndex, expectedName) => {
    expect(poolNameFromIndex(poolIndex)).toBe(expectedName);
  });
});

describe('movePlayerBetweenPools', () => {
  const seedOrder = ids(10);
  const pools: PoolDraft[] = [
    { name: 'A', playerIds: ['1', '6', '7', '10'] },
    { name: 'B', playerIds: ['2', '5', '8'] },
    { name: 'C', playerIds: ['3', '4', '9'] },
  ];

  it('moves the player and keeps the target pool ordered by seed', () => {
    const adjusted = movePlayerBetweenPools(pools, '6', 'B', seedOrder);

    expect(adjusted).toEqual([
      { name: 'A', playerIds: ['1', '7', '10'] },
      { name: 'B', playerIds: ['2', '5', '6', '8'] },
      { name: 'C', playerIds: ['3', '4', '9'] },
    ]);
    expect(pools[0]?.playerIds).toEqual(['1', '6', '7', '10']);
  });

  it.each([
    ['unknown', 'B', 'PLAYER_NOT_FOUND'],
    ['6', 'Z', 'TARGET_POOL_NOT_FOUND'],
    ['6', 'A', 'PLAYER_ALREADY_IN_TARGET_POOL'],
  ])('rejects moving %s to pool %s with %s', (playerId, targetPoolName, expectedCode) => {
    const error = captureError(() =>
      movePlayerBetweenPools(pools, playerId, targetPoolName, seedOrder),
    );

    expect(error).toMatchObject({ code: expectedCode });
  });

  it('refuses to leave fewer than 2 players in the source pool', () => {
    const smallPools: PoolDraft[] = [
      { name: 'A', playerIds: ['1', '2'] },
      { name: 'B', playerIds: ['3', '4', '5'] },
    ];

    const error = captureError(() => movePlayerBetweenPools(smallPools, '1', 'B', ids(5)));

    expect(error).toMatchObject({ code: 'SOURCE_POOL_TOO_SMALL' });
  });
});
