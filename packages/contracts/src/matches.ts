import { array, boolean, int, iso, nullable, object, optional, string, type z } from 'zod/mini';
import { matchStatusSchema } from './brackets';
import { entityIdSchema } from './entity-id';
import { tableStatusSchema } from './tournaments';

export function buildActiveTableMatchPath(
  tournamentId: string,
  tableNumber: number | string,
): string {
  return `/api/t/${tournamentId}/tables/${tableNumber}/active-match`;
}

export function buildPublicMatchPath(tournamentId: string, matchId: string): string {
  return `/api/t/${tournamentId}/matches/${matchId}`;
}

export function buildSubmitScorePath(tournamentId: string, matchId: string): string {
  return `${buildPublicMatchPath(tournamentId, matchId)}/submit-score`;
}

export function buildAdminRoomPath(tournamentId: string): string {
  return `/api/t/${tournamentId}/admin/room`;
}

export function buildAdminMatchPath(tournamentId: string, matchId: string): string {
  return `/api/t/${tournamentId}/admin/matches/${matchId}`;
}

export function buildAdminMatchActionPath(
  tournamentId: string,
  matchId: string,
  action: MatchAdminAction,
): string {
  return `${buildAdminMatchPath(tournamentId, matchId)}/${action}`;
}

export type MatchAdminAction =
  'assign' | 'unassign' | 'move' | 'reject-score' | 'validate' | 'correct' | 'forfeit';

export const setScoreSchema = object({ player1Points: int(), player2Points: int() });

export type SetScoreResponse = z.infer<typeof setScoreSchema>;

export const matchPlayerSchema = object({ id: entityIdSchema, displayName: string() });

export type MatchPlayer = z.infer<typeof matchPlayerSchema>;

export const publicMatchViewSchema = object({
  matchId: entityIdSchema,
  bracketName: string(),
  phaseLabel: nullable(string()),
  tableNumber: nullable(int()),
  status: matchStatusSchema,
  setsToWin: int(),
  pointsPerSet: int(),
  player1: matchPlayerSchema,
  player2: matchPlayerSchema,
  sets: nullable(array(setScoreSchema)),
  winnerId: nullable(entityIdSchema),
  isScoreEntryEnabled: boolean(),
});

export type PublicMatchView = z.infer<typeof publicMatchViewSchema>;

export const activeTableMatchResponseSchema = object({
  tableNumber: int(),
  match: nullable(publicMatchViewSchema),
});

export type ActiveTableMatchResponse = z.infer<typeof activeTableMatchResponseSchema>;

export const submitScoreRequestSchema = object({ sets: array(setScoreSchema) });

export type SubmitScoreRequest = z.infer<typeof submitScoreRequestSchema>;

export const roomMatchSchema = object({
  matchId: entityIdSchema,
  bracketId: entityIdSchema,
  bracketName: string(),
  poolName: nullable(string()),
  position: int(),
  status: matchStatusSchema,
  tableNumber: nullable(int()),
  setsToWin: int(),
  pointsPerSet: int(),
  player1: matchPlayerSchema,
  player2: matchPlayerSchema,
  sets: nullable(array(setScoreSchema)),
  startedAt: nullable(iso.datetime()),
  submittedAt: nullable(iso.datetime()),
  finishedAt: nullable(iso.datetime()),
  winnerId: nullable(entityIdSchema),
  forfeitedPlayerId: nullable(entityIdSchema),
});

export type RoomMatch = z.infer<typeof roomMatchSchema>;

export const roomTableSchema = object({
  number: int(),
  status: tableStatusSchema,
  match: nullable(roomMatchSchema),
});

export type RoomTable = z.infer<typeof roomTableSchema>;

export const busyPlayerSchema = object({ playerId: entityIdSchema, tableNumber: int() });

export type BusyPlayerView = z.infer<typeof busyPlayerSchema>;

export const queueEntrySchema = object({
  matchId: entityIdSchema,
  bracketId: entityIdSchema,
  bracketName: string(),
  poolName: nullable(string()),
  position: int(),
  player1: matchPlayerSchema,
  player2: matchPlayerSchema,
  busyPlayers: array(busyPlayerSchema),
  player1LastFinishedAt: nullable(iso.datetime()),
  player2LastFinishedAt: nullable(iso.datetime()),
});

export type QueueEntry = z.infer<typeof queueEntrySchema>;

export const roomViewSchema = object({
  tables: array(roomTableSchema),
  queue: array(queueEntrySchema),
  pendingValidation: array(roomMatchSchema),
  recentResults: array(roomMatchSchema),
  playedMatchCount: int(),
  totalMatchCount: int(),
});

export type RoomView = z.infer<typeof roomViewSchema>;

export const assignMatchRequestSchema = object({ tableNumber: int() });

export type AssignMatchRequest = z.infer<typeof assignMatchRequestSchema>;

export const validateMatchRequestSchema = object({ sets: optional(array(setScoreSchema)) });

export type ValidateMatchRequest = z.infer<typeof validateMatchRequestSchema>;

export const correctMatchRequestSchema = object({
  sets: array(setScoreSchema),
  confirmInvalidation: optional(boolean()),
});

export type CorrectMatchRequest = z.infer<typeof correctMatchRequestSchema>;

export const declareForfeitRequestSchema = object({ forfeitedPlayerId: entityIdSchema });

export type DeclareForfeitRequest = z.infer<typeof declareForfeitRequestSchema>;

export const playerBusyResponseSchema = object({
  error: string(),
  busyPlayers: array(busyPlayerSchema),
});

export type PlayerBusyResponse = z.infer<typeof playerBusyResponseSchema>;
