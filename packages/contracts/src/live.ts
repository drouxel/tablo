import { array, boolean, int, iso, nullable, object, string, type z } from 'zod/mini';
import { bracketFormatSchema, bracketStatusSchema, matchStatusSchema } from './brackets';
import { bracketTreeSchema } from './bracket-tree';
import { entityIdSchema } from './entity-id';
import { matchPlayerSchema, setScoreSchema } from './matches';
import { tableStatusSchema } from './tournaments';

/** Durée pendant laquelle un match nouvellement appelé est mis en évidence sur l'écran live. */
export const LIVE_RECENT_CALL_DURATION_MILLISECONDS = 120_000;

export function buildLiveViewPath(tournamentId: string): string {
  return `/api/t/${tournamentId}/live`;
}

export const liveMatchSchema = object({
  matchId: entityIdSchema,
  bracketName: string(),
  poolName: nullable(string()),
  status: matchStatusSchema,
  tableNumber: nullable(int()),
  player1: matchPlayerSchema,
  player2: matchPlayerSchema,
  sets: nullable(array(setScoreSchema)),
  winnerId: nullable(entityIdSchema),
  forfeitedPlayerId: nullable(entityIdSchema),
  startedAt: nullable(iso.datetime()),
});

export type LiveMatch = z.infer<typeof liveMatchSchema>;

export const liveTableSchema = object({
  number: int(),
  status: tableStatusSchema,
  match: nullable(liveMatchSchema),
});

export type LiveTable = z.infer<typeof liveTableSchema>;

export const liveStandingSchema = object({
  rank: int(),
  playerId: entityIdSchema,
  displayName: string(),
  matchPoints: int(),
  matchesPlayed: int(),
  wins: int(),
  losses: int(),
  forfeits: int(),
  setsWon: int(),
  setsLost: int(),
  pointsScored: int(),
  pointsConceded: int(),
  isTieUnresolved: boolean(),
});

export type LiveStanding = z.infer<typeof liveStandingSchema>;

export const livePoolSchema = object({
  poolId: entityIdSchema,
  name: string(),
  bracketId: entityIdSchema,
  bracketName: string(),
  isComplete: boolean(),
  standings: array(liveStandingSchema),
  matches: array(liveMatchSchema),
});

export type LivePool = z.infer<typeof livePoolSchema>;

export const liveBracketSchema = object({
  id: entityIdSchema,
  name: string(),
  format: bracketFormatSchema,
  status: bracketStatusSchema,
  playedMatchCount: int(),
  totalMatchCount: int(),
  trees: array(bracketTreeSchema),
});

export type LiveBracket = z.infer<typeof liveBracketSchema>;

/**
 * Photographie publique de la salle pour l'écran live. `generatedAt` est l'horloge du serveur :
 * le client s'en sert pour mesurer l'ancienneté des appels sans dépendre de sa propre horloge.
 */
export const liveViewSchema = object({
  generatedAt: iso.datetime(),
  tables: array(liveTableSchema),
  pools: array(livePoolSchema),
  brackets: array(liveBracketSchema),
});

export type LiveView = z.infer<typeof liveViewSchema>;
