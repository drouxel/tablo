import {
  array,
  boolean,
  enum as enumeration,
  int,
  nullable,
  object,
  string,
  type z,
} from 'zod/mini';
import { entityIdSchema } from './entity-id';

export function buildAdminBracketsPath(tournamentId: string): string {
  return `/api/t/${tournamentId}/admin/brackets`;
}

export function buildAdminBracketPath(tournamentId: string, bracketId: string): string {
  return `${buildAdminBracketsPath(tournamentId)}/${bracketId}`;
}

export function buildAdminGeneratePoolsPath(tournamentId: string, bracketId: string): string {
  return `${buildAdminBracketPath(tournamentId, bracketId)}/pools/generate`;
}

export function buildAdminMovePlayerPath(tournamentId: string, bracketId: string): string {
  return `${buildAdminBracketPath(tournamentId, bracketId)}/pools/move`;
}

export function buildAdminStartBracketPath(tournamentId: string, bracketId: string): string {
  return `${buildAdminBracketPath(tournamentId, bracketId)}/start`;
}

export const bracketFormatSchema = enumeration([
  'POULES_PUIS_TABLEAU',
  'TABLEAU_DIRECT',
  'POULE_UNIQUE',
]);

export const bracketStatusSchema = enumeration(['BROUILLON', 'ACTIF']);

export const matchStatusSchema = enumeration([
  'EN_ATTENTE',
  'PRET',
  'EN_COURS',
  'A_VALIDER',
  'TERMINE',
]);

export const poolPhaseSettingsSchema = object({
  poolSize: int(),
  qualifiersPerPool: int(),
  hasConsolation: boolean(),
  hasMainFullRanking: boolean(),
  hasConsolationFullRanking: boolean(),
});

export type PoolPhaseSettings = z.infer<typeof poolPhaseSettingsSchema>;

const bracketConfigurationShape = {
  name: string(),
  format: bracketFormatSchema,
  setsToWin: int(),
  pointsPerSet: int(),
  exclusiveGroup: nullable(string()),
  poolPhase: nullable(poolPhaseSettingsSchema),
};

export const bracketConfigurationRequestSchema = object(bracketConfigurationShape);

export type BracketConfigurationRequest = z.infer<typeof bracketConfigurationRequestSchema>;

export const bracketSchema = object({
  id: entityIdSchema,
  ...bracketConfigurationShape,
  status: bracketStatusSchema,
  registeredPlayerCount: int(),
});

export type Bracket = z.infer<typeof bracketSchema>;

export const bracketListResponseSchema = object({ brackets: array(bracketSchema) });

export type BracketListResponse = z.infer<typeof bracketListResponseSchema>;

export const poolSchema = object({
  id: entityIdSchema,
  name: string(),
  playerIds: array(entityIdSchema),
});

export type Pool = z.infer<typeof poolSchema>;

export const bracketMatchSchema = object({
  id: entityIdSchema,
  poolId: nullable(entityIdSchema),
  position: int(),
  player1Id: nullable(entityIdSchema),
  player2Id: nullable(entityIdSchema),
  status: matchStatusSchema,
  tableNumber: nullable(int()),
  sets: nullable(array(object({ player1Points: int(), player2Points: int() }))),
  winnerId: nullable(entityIdSchema),
  forfeitedPlayerId: nullable(entityIdSchema),
});

export type BracketMatch = z.infer<typeof bracketMatchSchema>;

export const bracketDetailSchema = object({
  bracket: bracketSchema,
  pools: array(poolSchema),
  matches: array(bracketMatchSchema),
});

export type BracketDetail = z.infer<typeof bracketDetailSchema>;

export const movePlayerRequestSchema = object({
  playerId: entityIdSchema,
  targetPoolId: entityIdSchema,
});

export type MovePlayerRequest = z.infer<typeof movePlayerRequestSchema>;
