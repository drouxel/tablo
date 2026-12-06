export interface SseMessage {
  readonly event: string;
  readonly data: string;
}

export interface SseParser {
  /** Ajoute un fragment de texte du flux et retourne les messages désormais complets. */
  feed(chunk: string): SseMessage[];
}

const DEFAULT_EVENT_TYPE = 'message';
const LINE_BREAK_PATTERN = /\r\n|\n|\r/;

interface PendingMessage {
  eventType: string;
  dataLines: string[];
}

/** Crée un analyseur incrémental du format `text/event-stream` ; les fragments peuvent couper lignes et messages. */
export function createSseParser(): SseParser {
  let buffer = '';
  let pending: PendingMessage = createPendingMessage();

  return {
    feed(chunk) {
      buffer += chunk;
      const messages: SseMessage[] = [];
      for (let line = takeLine(buffer); line !== null; line = takeLine(buffer)) {
        buffer = buffer.slice(line.consumedLength);
        const message = applyLine(pending, line.text);
        if (message !== null) {
          messages.push(message);
        }
        if (line.text === '') {
          pending = createPendingMessage();
        }
      }
      return messages;
    },
  };
}

function createPendingMessage(): PendingMessage {
  return { eventType: DEFAULT_EVENT_TYPE, dataLines: [] };
}

interface TakenLine {
  readonly text: string;
  readonly consumedLength: number;
}

function takeLine(buffer: string): TakenLine | null {
  const lineBreak = LINE_BREAK_PATTERN.exec(buffer);
  if (lineBreak === null) {
    return null;
  }
  const isCarriageReturnAtEnd = lineBreak[0] === '\r' && lineBreak.index === buffer.length - 1;
  if (isCarriageReturnAtEnd) {
    return null;
  }
  return {
    text: buffer.slice(0, lineBreak.index),
    consumedLength: lineBreak.index + lineBreak[0].length,
  };
}

function applyLine(pending: PendingMessage, line: string): SseMessage | null {
  if (line === '') {
    return pending.dataLines.length === 0
      ? null
      : { event: pending.eventType, data: pending.dataLines.join('\n') };
  }
  if (line.startsWith(':')) {
    return null;
  }
  const separatorIndex = line.indexOf(':');
  const field = separatorIndex === -1 ? line : line.slice(0, separatorIndex);
  const rawValue = separatorIndex === -1 ? '' : line.slice(separatorIndex + 1);
  const value = rawValue.startsWith(' ') ? rawValue.slice(1) : rawValue;
  if (field === 'event') {
    pending.eventType = value === '' ? DEFAULT_EVENT_TYPE : value;
  } else if (field === 'data') {
    pending.dataLines.push(value);
  }
  return null;
}
