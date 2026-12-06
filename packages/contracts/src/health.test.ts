import { describe, expect, it } from 'vitest';
import { healthResponseSchema } from './health';

describe('healthResponseSchema', () => {
  it('accepts a degraded status with an unreachable database', () => {
    expect(
      healthResponseSchema.safeParse({ status: 'degraded', isDatabaseReachable: false }).success,
    ).toBe(true);
  });

  it('rejects an unknown status', () => {
    expect(
      healthResponseSchema.safeParse({ status: 'down', isDatabaseReachable: false }).success,
    ).toBe(false);
  });
});
