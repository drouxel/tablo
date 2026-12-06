import { describe, expect, it } from 'vitest';
import { parseHeartbeatEventData } from './heartbeat-event.helper';

describe('parseHeartbeatEventData', () => {
  it('returns the data of a valid heartbeat', () => {
    const rawEventData = JSON.stringify({ sentAt: '2026-03-14T10:00:00.000Z' });

    expect(parseHeartbeatEventData(rawEventData)).toEqual({ sentAt: '2026-03-14T10:00:00.000Z' });
  });

  it.each([
    ['non-string data', undefined],
    ['malformed JSON', '{'],
    ['wrong shape', JSON.stringify({ at: 1 })],
    ['invalid date', JSON.stringify({ sentAt: 'tomorrow' })],
  ])('returns null for %s', (_description, rawEventData) => {
    expect(parseHeartbeatEventData(rawEventData)).toBeNull();
  });
});
