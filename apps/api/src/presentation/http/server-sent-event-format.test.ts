import { describe, expect, it } from 'vitest';
import { formatServerSentEvent } from './server-sent-event-format';

describe('formatServerSentEvent', () => {
  it('writes id, event name and JSON data terminated by a blank line', () => {
    expect(formatServerSentEvent({ id: 7, type: 'table-called', data: { tableNumber: 4 } })).toBe(
      'id: 7\nevent: table-called\ndata: {"tableNumber":4}\n\n',
    );
  });

  it('omits the id line when the event has no identifier', () => {
    expect(formatServerSentEvent({ type: 'heartbeat', data: { sentAt: 'now' } })).toBe(
      'event: heartbeat\ndata: {"sentAt":"now"}\n\n',
    );
  });

  it('keeps multi-line strings on a single data line', () => {
    expect(formatServerSentEvent({ type: 'note', data: 'a\nb' })).toBe(
      'event: note\ndata: "a\\nb"\n\n',
    );
  });
});
