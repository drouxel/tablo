import { describe, expect, it } from 'vitest';
import { createSseParser } from './sse-parser.helper';

describe('createSseParser', () => {
  it('returns a message once its blank line has arrived', () => {
    const parser = createSseParser();

    expect(parser.feed('event: room-changed\ndata: {}\n')).toEqual([]);
    expect(parser.feed('\n')).toEqual([{ event: 'room-changed', data: '{}' }]);
  });

  it('reassembles messages split anywhere, including inside a line', () => {
    const parser = createSseParser();
    const stream = 'event: heartbeat\ndata: {"sentAt":"x"}\n\nevent: room-changed\ndata: {}\n\n';

    const messages = [...stream].flatMap((character) => parser.feed(character));

    expect(messages).toEqual([
      { event: 'heartbeat', data: '{"sentAt":"x"}' },
      { event: 'room-changed', data: '{}' },
    ]);
  });

  it('returns several messages of one chunk in order', () => {
    const parser = createSseParser();

    expect(parser.feed('event: a\ndata: 1\n\nevent: b\ndata: 2\n\n')).toEqual([
      { event: 'a', data: '1' },
      { event: 'b', data: '2' },
    ]);
  });

  it('accepts CRLF and CR line breaks, even when CRLF is cut in two', () => {
    const parser = createSseParser();

    expect(parser.feed('event: a\r\ndata: 1\r')).toEqual([]);
    expect(parser.feed('\n\r\n')).toEqual([{ event: 'a', data: '1' }]);
    expect(parser.feed('event: b\rdata: 2\r\r')).toEqual([]);
    expect(parser.feed('x')).toEqual([{ event: 'b', data: '2' }]);
  });

  it('joins several data lines and strips one leading space only', () => {
    const parser = createSseParser();

    expect(parser.feed('data:  first\ndata: second\n\n')).toEqual([
      { event: 'message', data: ' first\nsecond' },
    ]);
  });

  it('ignores comments, ids, retry and unknown fields', () => {
    const parser = createSseParser();

    expect(parser.feed(': keep-alive\nretry: 3000\nid: 7\nfoo: bar\ndata: x\n\n')).toEqual([
      { event: 'message', data: 'x' },
    ]);
  });

  it('does not dispatch a block without data', () => {
    const parser = createSseParser();

    expect(parser.feed('retry: 3000\n\nevent: a\n\n')).toEqual([]);
    expect(parser.feed('data: 1\n\n')).toEqual([{ event: 'message', data: '1' }]);
  });

  it('handles a field without colon and an empty event name', () => {
    const parser = createSseParser();

    expect(parser.feed('event\ndata\n\n')).toEqual([{ event: 'message', data: '' }]);
  });
});
