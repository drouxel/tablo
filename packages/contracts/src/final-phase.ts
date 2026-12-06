import { array, boolean, enum as enumeration, int, object, string, type z } from 'zod/mini';
import { entityIdSchema } from './entity-id';
import { bracketTreeSchema } from './bracket-tree';
import { liveStandingSchema } from './live';

export function buildAdminFinalPhasePath(tournamentId: string, bracketId: string): string {
  return `/api/t/${tournamentId}/admin/brackets/${bracketId}/final-phase`;
}

export function buildAdminPoolTieOrderPath(
  tournamentId: string,
  bracketId: string,
  poolId: string,
): string {
  return `/api/t/${tournamentId}/admin/brackets/${bracketId}/pools/${poolId}/tie-order`;
}

export function buildAdminBracketRankingPath(tournamentId: string, bracketId: string): string {
  return `/api/t/${tournamentId}/admin/brackets/${bracketId}/ranking`;
}

export function buildAdminRankingsPath(tournamentId: string): string {
  return `/api/t/${tournamentId}/admin/rankings`;
}

export const finalPhaseBlockerSchema = enumeration([
  'POOLS_NOT_FINISHED',
  'UNRESOLVED_TIES',
  'NOT_ENOUGH_PLAYERS',
]);

export type FinalPhaseBlocker = z.infer<typeof finalPhaseBlockerSchema>;

export const poolRankingSchema = object({
  poolId: entityIdSchema,
  name: string(),
  isComplete: boolean(),
  standings: array(liveStandingSchema),
  unresolvedTieGroups: array(array(entityIdSchema)),
  tieOrder: array(entityIdSchema),
});

export type PoolRankingResponse = z.infer<typeof poolRankingSchema>;

export const finalPhaseSchema = object({
  isGenerated: boolean(),
  canGenerate: boolean(),
  blockers: array(finalPhaseBlockerSchema),
  pools: array(poolRankingSchema),
  trees: array(bracketTreeSchema),
});

export type FinalPhase = z.infer<typeof finalPhaseSchema>;

export const setPoolTieOrderRequestSchema = object({ playerIds: array(entityIdSchema) });

export type SetPoolTieOrderRequest = z.infer<typeof setPoolTieOrderRequestSchema>;

export const rankingEntrySchema = object({
  playerId: entityIdSchema,
  displayName: string(),
  placeFrom: int(),
  placeTo: int(),
});

export type RankingEntry = z.infer<typeof rankingEntrySchema>;

export const rankingSectionSchema = object({
  title: string(),
  isComplete: boolean(),
  entries: array(rankingEntrySchema),
});

export type RankingSection = z.infer<typeof rankingSectionSchema>;

export const bracketRankingSchema = object({
  bracketId: entityIdSchema,
  bracketName: string(),
  isComplete: boolean(),
  sections: array(rankingSectionSchema),
});

export type BracketRanking = z.infer<typeof bracketRankingSchema>;

export const tournamentRankingsSchema = object({ brackets: array(bracketRankingSchema) });

export type TournamentRankings = z.infer<typeof tournamentRankingsSchema>;

export const affectedMatchSchema = object({
  matchId: entityIdSchema,
  label: string(),
  playersLabel: string(),
});

export type AffectedMatch = z.infer<typeof affectedMatchSchema>;

export const correctionBlockedResponseSchema = object({
  error: string(),
  blockingMatches: array(affectedMatchSchema),
});

export const correctionNeedsConfirmationResponseSchema = object({
  error: string(),
  invalidatedMatches: array(affectedMatchSchema),
});

export const finalPhaseNotReadyResponseSchema = object({
  error: string(),
  blockers: array(finalPhaseBlockerSchema),
});
