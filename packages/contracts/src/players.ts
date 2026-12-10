import {
  array,
  boolean,
  discriminatedUnion,
  enum as enumeration,
  int,
  literal,
  nullable,
  object,
  optional,
  string,
  type z,
} from 'zod/mini';
import { entityIdSchema } from './entity-id';

export function buildAdminPlayersPath(tournamentId: string): string {
  return `/api/t/${tournamentId}/admin/players`;
}

export function buildAdminPlayerPath(tournamentId: string, playerId: string): string {
  return `${buildAdminPlayersPath(tournamentId)}/${playerId}`;
}

export function buildAdminPlayerStatusPath(tournamentId: string, playerId: string): string {
  return `${buildAdminPlayerPath(tournamentId, playerId)}/status`;
}

export function buildAdminPlayerRegistrationsPath(tournamentId: string, playerId: string): string {
  return `${buildAdminPlayerPath(tournamentId, playerId)}/registrations`;
}

export function buildAdminPlayerRegistrationPath(
  tournamentId: string,
  playerId: string,
  bracketId: string,
): string {
  return `${buildAdminPlayerRegistrationsPath(tournamentId, playerId)}/${bracketId}`;
}

export function buildAdminPlayersImportPath(tournamentId: string): string {
  return `${buildAdminPlayersPath(tournamentId)}/import`;
}

export const playerGlobalStatusSchema = enumeration(['PRESENT', 'ABSENT', 'FORFAIT']);

export const playerSchema = object({
  id: entityIdSchema,
  firstName: string(),
  lastName: string(),
  rating: int(),
  globalStatus: playerGlobalStatusSchema,
  bracketIds: array(entityIdSchema),
});

export type Player = z.infer<typeof playerSchema>;

export const playerListResponseSchema = object({ players: array(playerSchema) });

export type PlayerListResponse = z.infer<typeof playerListResponseSchema>;

export const createPlayerRequestSchema = object({
  firstName: string(),
  lastName: string(),
  rating: optional(int()),
});

export type CreatePlayerRequest = z.infer<typeof createPlayerRequestSchema>;

export const updatePlayerRequestSchema = object({
  firstName: string(),
  lastName: string(),
  rating: int(),
});

export type UpdatePlayerRequest = z.infer<typeof updatePlayerRequestSchema>;

export const changePlayerStatusRequestSchema = object({ globalStatus: playerGlobalStatusSchema });

export type ChangePlayerStatusRequest = z.infer<typeof changePlayerStatusRequestSchema>;

export const forfeitCascadeResultSchema = object({ awardedMatchCount: int() });

export type ForfeitCascadeResult = z.infer<typeof forfeitCascadeResultSchema>;

export const changePlayerStatusResponseSchema = object({
  player: playerSchema,
  forfeitCascade: forfeitCascadeResultSchema,
});

export type ChangePlayerStatusResponse = z.infer<typeof changePlayerStatusResponseSchema>;

export const registerPlayerRequestSchema = object({
  bracketId: entityIdSchema,
  shouldForce: optional(boolean()),
});

export type RegisterPlayerRequest = z.infer<typeof registerPlayerRequestSchema>;

export const registrationConflictSchema = discriminatedUnion('kind', [
  object({ kind: literal('MAX_BRACKETS_REACHED'), maximumBracketsPerPlayer: int() }),
  object({
    kind: literal('EXCLUSIVE_GROUP_CONFLICT'),
    conflictingBracketIds: array(entityIdSchema),
  }),
]);

export type RegistrationConflict = z.infer<typeof registrationConflictSchema>;

export const registrationConflictResponseSchema = object({
  error: string(),
  conflict: registrationConflictSchema,
});

export type RegistrationConflictResponse = z.infer<typeof registrationConflictResponseSchema>;

export const importPlayerRowSchema = object({
  lineNumber: int(),
  lastName: string(),
  firstName: string(),
  rating: int(),
  bracketNames: array(string()),
});

export type ImportPlayerRow = z.infer<typeof importPlayerRowSchema>;

export const importPlayersRequestSchema = object({
  rows: array(importPlayerRowSchema),
  shouldForcePolicyConflicts: optional(boolean()),
});

export type ImportPlayersRequest = z.infer<typeof importPlayersRequestSchema>;

export const importPlayersResponseSchema = object({
  createdPlayerCount: int(),
  registrationCount: int(),
});

export type ImportPlayersResponse = z.infer<typeof importPlayersResponseSchema>;

export const importLineErrorSchema = object({
  lineNumber: int(),
  code: string(),
  detail: nullable(string()),
});

export type ImportLineError = z.infer<typeof importLineErrorSchema>;

export const importRejectedResponseSchema = object({
  error: string(),
  lineErrors: array(importLineErrorSchema),
  hasOnlyForceableErrors: boolean(),
});

export type ImportRejectedResponse = z.infer<typeof importRejectedResponseSchema>;
