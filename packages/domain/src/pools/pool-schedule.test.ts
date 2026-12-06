import { describe, expect, it } from 'vitest';
import { buildPoolMatchSchedule } from './pool-schedule';

const ids = (count: number) => Array.from({ length: count }, (_unused, index) => `p${index + 1}`);

const asPositions = (playerIds: string[]) =>
  buildPoolMatchSchedule(playerIds).map(
    (fixture) => `${fixture.player1Id.slice(1)}-${fixture.player2Id.slice(1)}`,
  );

describe('buildPoolMatchSchedule', () => {
  it('orders a pool of 3 as 1-3, 2-3, 1-2', () => {
    expect(asPositions(ids(3))).toEqual(['1-3', '2-3', '1-2']);
  });

  it('orders a pool of 4 as 1-4, 2-3, 1-3, 2-4, 1-2, 3-4', () => {
    expect(asPositions(ids(4))).toEqual(['1-4', '2-3', '1-3', '2-4', '1-2', '3-4']);
  });

  it.each([2, 5, 6, 7, 8])(
    'makes every player of a pool of %i meet each other player exactly once',
    (playerCount) => {
      const pairs = asPositions(ids(playerCount));

      expect(pairs).toHaveLength((playerCount * (playerCount - 1)) / 2);
      expect(new Set(pairs).size).toBe(pairs.length);
    },
  );

  it('plays nothing for fewer than 2 players', () => {
    expect(buildPoolMatchSchedule([])).toEqual([]);
    expect(buildPoolMatchSchedule(['p1'])).toEqual([]);
  });

  it('keeps the actual player identifiers in seed order', () => {
    expect(buildPoolMatchSchedule(['alice', 'bob', 'chloe'])).toEqual([
      { player1Id: 'alice', player2Id: 'chloe' },
      { player1Id: 'bob', player2Id: 'chloe' },
      { player1Id: 'alice', player2Id: 'bob' },
    ]);
  });
});
