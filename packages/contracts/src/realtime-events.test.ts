import { describe, expect, it } from 'vitest';
import { buildPublicEventsPath, heartbeatEventDataSchema } from './realtime-events';

describe('buildPublicEventsPath', () => {
  it('prefixes the public events stream with the tournament identifier', () => {
    expect(buildPublicEventsPath('0192f3a4-7b1c-7d2e-8f3a-5c6d7e8f9a0b')).toBe(
      '/api/t/0192f3a4-7b1c-7d2e-8f3a-5c6d7e8f9a0b/events/public',
    );
  });
});

describe('heartbeatEventDataSchema', () => {
  it('accepts an ISO date time', () => {
    expect(heartbeatEventDataSchema.safeParse({ sentAt: '2026-11-28T09:30:00.000Z' }).success).toBe(
      true,
    );
  });

  it('rejects a missing date', () => {
    expect(heartbeatEventDataSchema.safeParse({}).success).toBe(false);
  });
});
