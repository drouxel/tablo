import { describe, expect, it } from 'vitest';
import { buildLiveViewPath, liveViewSchema } from './live';

describe('buildLiveViewPath', () => {
  it('prefixes the live snapshot with the tournament identifier', () => {
    expect(buildLiveViewPath('0192f3a4-7b1c-7d2e-8f3a-5c6d7e8f9a0b')).toBe(
      '/api/t/0192f3a4-7b1c-7d2e-8f3a-5c6d7e8f9a0b/live',
    );
  });
});

describe('liveViewSchema', () => {
  it('accepts an empty room', () => {
    const view = { generatedAt: '2026-11-28T10:00:00.000Z', tables: [], pools: [], brackets: [] };

    expect(liveViewSchema.safeParse(view).success).toBe(true);
  });

  it('rejects a snapshot without its server time', () => {
    expect(liveViewSchema.safeParse({ tables: [], pools: [], brackets: [] }).success).toBe(false);
  });
});
