import { describe, expect, it } from 'vitest';
import { arrangeKnockoutEntrants } from './knockout-arrangement';
import type { KnockoutEntrant } from './knockout-types';

function entrants(poolIds: readonly (string | null)[]): KnockoutEntrant[] {
  return poolIds.map((poolId, index) => ({ playerId: `p${index}`, poolId }));
}

function conflictCount(arranged: readonly KnockoutEntrant[], exemptCount: number): number {
  const barrageCount = (arranged.length - exemptCount) / 2;
  return Array.from({ length: barrageCount }, (_, index) => [
    arranged[exemptCount + index] as KnockoutEntrant,
    arranged[arranged.length - 1 - index] as KnockoutEntrant,
  ]).filter(([strong, weak]) => strong?.poolId !== null && strong?.poolId === weak?.poolId).length;
}

describe('arrangeKnockoutEntrants', () => {
  it('returns the input unchanged without barrage', () => {
    const input = entrants(['A', 'A', 'B', 'B']);
    expect(arrangeKnockoutEntrants(input)).toEqual(input);
  });

  it('keeps an arrangement that has no conflict', () => {
    const input = entrants(['A', 'B', 'C', 'A', 'B', 'C', 'D', 'D', 'E', 'E', 'F']);
    expect(arrangeKnockoutEntrants(input)).toEqual(input);
  });

  it('separates same-pool opponents and leaves exempt entrants and strong sides in place', () => {
    const input = entrants(['A', 'B', 'C', 'D', 'E', 'A', 'B', 'C', 'D', 'E', 'A']);
    const arranged = arrangeKnockoutEntrants(input);

    expect(conflictCount(input, 5)).toBeGreaterThan(0);
    expect(conflictCount(arranged, 5)).toBe(0);
    expect(arranged.slice(0, 8)).toEqual(input.slice(0, 8));
    expect([...arranged].sort((a, b) => a.playerId.localeCompare(b.playerId))).toEqual(
      [...input].sort((a, b) => a.playerId.localeCompare(b.playerId)),
    );
  });

  it('never fails and keeps the unavoidable conflict when everyone shares a pool', () => {
    const input = entrants(['A', 'A', 'A', 'A', 'A']);
    expect(arrangeKnockoutEntrants(input)).toEqual(input);
  });

  it('minimizes conflicts when none can be avoided entirely', () => {
    const input = entrants(['z', 'z', 'z', 'z', 'a', 'a', 'a', 'b', 'b', 'b', 'a', 'a']);
    const arranged = arrangeKnockoutEntrants(input);

    expect(conflictCount(input, 4)).toBe(3);
    expect(conflictCount(arranged, 4)).toBe(1);
  });

  it('treats entrants without pool as never in conflict', () => {
    const input = entrants([null, null, null, null, null]);
    expect(arrangeKnockoutEntrants(input)).toEqual(input);
  });

  it('stops searching on large impossible cases without throwing', () => {
    const input = entrants(Array<string>(47).fill('A'));
    expect(arrangeKnockoutEntrants(input)).toEqual(input);
  });
});
