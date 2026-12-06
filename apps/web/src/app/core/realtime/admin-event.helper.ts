import {
  HEARTBEAT_EVENT_TYPE,
  MATCH_CHANGED_EVENT_TYPE,
  ROOM_CHANGED_EVENT_TYPE,
  SCORE_SUBMITTED_EVENT_TYPE,
  TABLE_CHANGED_EVENT_TYPE,
  heartbeatEventDataSchema,
  matchChangedEventDataSchema,
  roomChangedEventDataSchema,
  scoreSubmittedEventDataSchema,
  tableChangedEventDataSchema,
} from '@tablo/contracts';
import type { ResponseSchema } from '../api/api-request.helper';
import type { SseMessage } from './sse-parser.helper';

export type AdminStreamEvent =
  | { readonly type: typeof HEARTBEAT_EVENT_TYPE }
  | { readonly type: typeof ROOM_CHANGED_EVENT_TYPE }
  | {
      readonly type: typeof SCORE_SUBMITTED_EVENT_TYPE;
      readonly matchId: string;
      readonly tableNumber: number;
    }
  | { readonly type: typeof TABLE_CHANGED_EVENT_TYPE; readonly tableNumber: number }
  | { readonly type: typeof MATCH_CHANGED_EVENT_TYPE; readonly matchId: string };

interface EventDefinition {
  readonly schema: ResponseSchema<object>;
  readonly hasPayload: boolean;
}

const EVENT_DEFINITIONS: Readonly<Record<string, EventDefinition>> = {
  [HEARTBEAT_EVENT_TYPE]: { schema: heartbeatEventDataSchema, hasPayload: false },
  [ROOM_CHANGED_EVENT_TYPE]: { schema: roomChangedEventDataSchema, hasPayload: false },
  [SCORE_SUBMITTED_EVENT_TYPE]: { schema: scoreSubmittedEventDataSchema, hasPayload: true },
  [TABLE_CHANGED_EVENT_TYPE]: { schema: tableChangedEventDataSchema, hasPayload: true },
  [MATCH_CHANGED_EVENT_TYPE]: { schema: matchChangedEventDataSchema, hasPayload: true },
};

function parseData(schema: ResponseSchema<object>, rawData: string): object | null {
  try {
    return schema.safeParse(JSON.parse(rawData)).data ?? null;
  } catch {
    return null;
  }
}

/** Retourne l'événement typé d'un message du flux d'administration, ou `null` s'il est inconnu ou invalide. */
export function parseAdminStreamEvent(message: SseMessage): AdminStreamEvent | null {
  const definition = Object.hasOwn(EVENT_DEFINITIONS, message.event)
    ? EVENT_DEFINITIONS[message.event]
    : undefined;
  const data = definition === undefined ? null : parseData(definition.schema, message.data);
  if (definition === undefined || data === null) {
    return null;
  }
  return { type: message.event, ...(definition.hasPayload ? data : {}) } as AdminStreamEvent;
}
