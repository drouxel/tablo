import { describe, expect, it } from 'vitest';
import { parsePublicRealtimeEvent } from './public-realtime-event.helper';

describe('parsePublicRealtimeEvent', () => {
  it('reads a table change', () => {
    expect(parsePublicRealtimeEvent('table-changed', '{"tableNumber":7}')).toEqual({
      type: 'table-changed',
      tableNumber: 7,
    });
  });

  it('reads a match change', () => {
    expect(parsePublicRealtimeEvent('match-changed', '{"matchId":"abc"}')).toEqual({
      type: 'match-changed',
      matchId: 'abc',
    });
  });

  it('reads a bracket change', () => {
    expect(parsePublicRealtimeEvent('bracket-changed', '{"bracketId":"b1"}')).toEqual({
      type: 'bracket-changed',
      bracketId: 'b1',
    });
  });

  it.each([
    ['table-changed', '{"tableNumber":"7"}'],
    ['table-changed', 'not json'],
    ['match-changed', '{}'],
    ['match-changed', undefined],
    ['bracket-changed', '{"bracketId":3}'],
    ['room-changed', '{}'],
  ])('ignores %s with data %s', (eventType, data) => {
    expect(parsePublicRealtimeEvent(eventType, data)).toBeNull();
  });
});
