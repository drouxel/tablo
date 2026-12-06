import {
  BRACKET_CHANGED_EVENT_TYPE,
  MATCH_CHANGED_EVENT_TYPE,
  TABLE_CHANGED_EVENT_TYPE,
  bracketChangedEventDataSchema,
  matchChangedEventDataSchema,
  tableChangedEventDataSchema,
} from '@tablo/contracts';

export type PublicRealtimeEvent =
  | { readonly type: typeof TABLE_CHANGED_EVENT_TYPE; readonly tableNumber: number }
  | { readonly type: typeof MATCH_CHANGED_EVENT_TYPE; readonly matchId: string }
  | { readonly type: typeof BRACKET_CHANGED_EVENT_TYPE; readonly bracketId: string };

export const PUBLIC_REALTIME_EVENT_TYPES = [
  TABLE_CHANGED_EVENT_TYPE,
  MATCH_CHANGED_EVENT_TYPE,
  BRACKET_CHANGED_EVENT_TYPE,
] as const;

function parseJson(rawEventData: unknown): unknown {
  if (typeof rawEventData !== 'string') {
    return null;
  }
  try {
    return JSON.parse(rawEventData);
  } catch {
    return null;
  }
}

/** Retourne l'événement public typé d'un message du flux, ou null si son contenu est invalide. */
export function parsePublicRealtimeEvent(
  eventType: string,
  rawEventData: unknown,
): PublicRealtimeEvent | null {
  const data = parseJson(rawEventData);
  if (eventType === TABLE_CHANGED_EVENT_TYPE) {
    const parsingResult = tableChangedEventDataSchema.safeParse(data);
    return parsingResult.success
      ? { type: TABLE_CHANGED_EVENT_TYPE, tableNumber: parsingResult.data.tableNumber }
      : null;
  }
  if (eventType === MATCH_CHANGED_EVENT_TYPE) {
    const parsingResult = matchChangedEventDataSchema.safeParse(data);
    return parsingResult.success
      ? { type: MATCH_CHANGED_EVENT_TYPE, matchId: parsingResult.data.matchId }
      : null;
  }
  if (eventType === BRACKET_CHANGED_EVENT_TYPE) {
    const parsingResult = bracketChangedEventDataSchema.safeParse(data);
    return parsingResult.success
      ? { type: BRACKET_CHANGED_EVENT_TYPE, bracketId: parsingResult.data.bracketId }
      : null;
  }
  return null;
}
