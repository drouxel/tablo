import { int, iso, object, string, type z } from 'zod/mini';

export const HEARTBEAT_EVENT_TYPE = 'heartbeat';

export const HEARTBEAT_INTERVAL_MILLISECONDS = 15_000;

export const heartbeatEventDataSchema = object({
  sentAt: iso.datetime(),
});

export type HeartbeatEventData = z.infer<typeof heartbeatEventDataSchema>;

export function buildPublicEventsPath(tournamentId: string): string {
  return `/api/t/${tournamentId}/events/public`;
}

export const TABLE_CHANGED_EVENT_TYPE = 'table-changed';
export const MATCH_CHANGED_EVENT_TYPE = 'match-changed';
export const BRACKET_CHANGED_EVENT_TYPE = 'bracket-changed';
export const ROOM_CHANGED_EVENT_TYPE = 'room-changed';
export const SCORE_SUBMITTED_EVENT_TYPE = 'score-submitted';

export function buildAdminEventsPath(tournamentId: string): string {
  return `/api/t/${tournamentId}/events/admin`;
}

export const tableChangedEventDataSchema = object({ tableNumber: int() });

export type TableChangedEventData = z.infer<typeof tableChangedEventDataSchema>;

export const matchChangedEventDataSchema = object({ matchId: string() });

export type MatchChangedEventData = z.infer<typeof matchChangedEventDataSchema>;

export const bracketChangedEventDataSchema = object({ bracketId: string() });

export type BracketChangedEventData = z.infer<typeof bracketChangedEventDataSchema>;

export const roomChangedEventDataSchema = object({});

export type RoomChangedEventData = z.infer<typeof roomChangedEventDataSchema>;

export const scoreSubmittedEventDataSchema = object({ matchId: string(), tableNumber: int() });

export type ScoreSubmittedEventData = z.infer<typeof scoreSubmittedEventDataSchema>;
