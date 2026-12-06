import { describe, expect, it } from 'vitest';
import { parseAdminStreamEvent } from './admin-event.helper';

describe('parseAdminStreamEvent', () => {
  it.each([
    [{ event: 'heartbeat', data: '{"sentAt":"2026-03-14T10:00:00.000Z"}' }, { type: 'heartbeat' }],
    [{ event: 'room-changed', data: '{}' }, { type: 'room-changed' }],
    [
      { event: 'score-submitted', data: '{"matchId":"m1","tableNumber":4}' },
      { type: 'score-submitted', matchId: 'm1', tableNumber: 4 },
    ],
    [
      { event: 'table-changed', data: '{"tableNumber":2}' },
      { type: 'table-changed', tableNumber: 2 },
    ],
    [
      { event: 'match-changed', data: '{"matchId":"m2"}' },
      { type: 'match-changed', matchId: 'm2' },
    ],
  ])('types %j', (message, expected) => {
    expect(parseAdminStreamEvent(message)).toEqual(expected);
  });

  it.each([
    { event: 'heartbeat', data: '{"sentAt":"yesterday"}' },
    { event: 'room-changed', data: 'not json' },
    { event: 'score-submitted', data: '{"matchId":"m1"}' },
    { event: 'table-changed', data: '{"tableNumber":"two"}' },
    { event: 'match-changed', data: '{}' },
    { event: 'unknown', data: '{}' },
    { event: 'message', data: '{}' },
  ])('rejects %j', (message) => {
    expect(parseAdminStreamEvent(message)).toBeNull();
  });
});
