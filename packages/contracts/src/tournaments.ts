import {
  array,
  boolean,
  discriminatedUnion,
  enum as enumeration,
  int,
  iso,
  literal,
  nullable,
  object,
  optional,
  string,
  type z,
} from 'zod/mini';
import { tournamentIdSchema } from './tournament-id';

export const INSTANCE_INFO_PATH = '/api/instance';
export const CREATE_TOURNAMENT_PATH = '/api/tournaments';
export const CREATION_KEY_HEADER = 'x-creation-key';

export function buildTournamentPath(tournamentId: string): string {
  return `/api/t/${tournamentId}`;
}

export function buildAdminLoginPath(tournamentId: string): string {
  return `/api/t/${tournamentId}/admin/login`;
}

export function buildAdminTournamentPath(tournamentId: string): string {
  return `/api/t/${tournamentId}/admin/tournament`;
}

export function buildAdminSettingsPath(tournamentId: string): string {
  return `/api/t/${tournamentId}/admin/settings`;
}

export const API_ERROR_CODES = {
  invalidRequest: 'INVALID_REQUEST',
  invalidTournamentConfiguration: 'INVALID_TOURNAMENT_CONFIGURATION',
  creationKeyInvalid: 'CREATION_KEY_INVALID',
  invalidPin: 'INVALID_PIN',
  unauthorized: 'UNAUTHORIZED',
  tournamentNotFound: 'TOURNAMENT_NOT_FOUND',
  invalidPublicBaseUrl: 'INVALID_PUBLIC_BASE_URL',
  tooManyRequests: 'TOO_MANY_REQUESTS',
  playerNotFound: 'PLAYER_NOT_FOUND',
  bracketNotFound: 'BRACKET_NOT_FOUND',
  invalidPlayer: 'INVALID_PLAYER',
  invalidBracketConfiguration: 'INVALID_BRACKET_CONFIGURATION',
  bracketNameAlreadyUsed: 'BRACKET_NAME_ALREADY_USED',
  bracketNotEditable: 'BRACKET_NOT_EDITABLE',
  alreadyRegistered: 'ALREADY_REGISTERED',
  notRegistered: 'NOT_REGISTERED',
  registrationPolicyConflict: 'REGISTRATION_POLICY_CONFLICT',
  playerImportRejected: 'PLAYER_IMPORT_REJECTED',
  playerInStartedBracket: 'PLAYER_IN_STARTED_BRACKET',
  poolsNotGeneratable: 'POOLS_NOT_GENERATABLE',
  poolMoveRejected: 'POOL_MOVE_REJECTED',
  poolsNotGenerated: 'POOLS_NOT_GENERATED',
  matchNotFound: 'MATCH_NOT_FOUND',
  tableNotFound: 'TABLE_NOT_FOUND',
  tableNotFree: 'TABLE_NOT_FREE',
  playerBusy: 'PLAYER_BUSY',
  invalidMatchScore: 'INVALID_MATCH_SCORE',
  scoreEntryDisabled: 'SCORE_ENTRY_DISABLED',
  invalidMatchState: 'INVALID_MATCH_STATE',
  finalPhaseNotReady: 'FINAL_PHASE_NOT_READY',
  finalPhaseNotApplicable: 'FINAL_PHASE_NOT_APPLICABLE',
  finalPhaseAlreadyGenerated: 'FINAL_PHASE_ALREADY_GENERATED',
  finalPhaseNotGenerated: 'FINAL_PHASE_NOT_GENERATED',
  finalPhaseResetRefused: 'FINAL_PHASE_RESET_REFUSED',
  poolNotFound: 'POOL_NOT_FOUND',
  poolTieOrderInvalid: 'POOL_TIE_ORDER_INVALID',
  correctionBlocked: 'CORRECTION_BLOCKED',
  correctionNeedsConfirmation: 'CORRECTION_NEEDS_CONFIRMATION',
} as const;

export const apiErrorResponseSchema = object({
  error: string(),
  violations: optional(array(string())),
});

export type ApiErrorResponse = z.infer<typeof apiErrorResponseSchema>;

export const scoreEntryModeSchema = enumeration(['QR_CODE', 'PAPER_SHEET', 'HYBRID']);

export const multiBracketPolicySchema = discriminatedUnion('kind', [
  object({ kind: literal('UNLIMITED') }),
  object({ kind: literal('MAX_N'), maximumBracketsPerPlayer: int() }),
  object({ kind: literal('EXCLUSIVE_GROUPS') }),
]);

export const tableStatusSchema = enumeration(['LIBRE', 'OCCUPEE']);

export const instanceInfoSchema = object({ isCreationKeyRequired: boolean() });

export type InstanceInfo = z.infer<typeof instanceInfoSchema>;

export const createTournamentRequestSchema = object({
  name: string(),
  date: string(),
  tableCount: int(),
  multiBracketPolicy: multiBracketPolicySchema,
  scoreEntryMode: scoreEntryModeSchema,
  pin: string(),
});

export type CreateTournamentRequest = z.infer<typeof createTournamentRequestSchema>;

export const accessTokenResponseSchema = object({
  accessToken: string(),
  expiresAt: iso.datetime(),
});

export type AccessTokenResponse = z.infer<typeof accessTokenResponseSchema>;

export const createTournamentResponseSchema = object({
  tournamentId: tournamentIdSchema,
  accessToken: string(),
  expiresAt: iso.datetime(),
});

export type CreateTournamentResponse = z.infer<typeof createTournamentResponseSchema>;

export const refereeLoginRequestSchema = object({ pin: string() });

export type RefereeLoginRequest = z.infer<typeof refereeLoginRequestSchema>;

export const tournamentPublicInfoSchema = object({
  id: tournamentIdSchema,
  name: string(),
  date: iso.date(),
  tableCount: int(),
  scoreEntryMode: scoreEntryModeSchema,
});

export type TournamentPublicInfo = z.infer<typeof tournamentPublicInfoSchema>;

export const tableViewSchema = object({ number: int(), status: tableStatusSchema });

export type TableView = z.infer<typeof tableViewSchema>;

export const tournamentAdminViewSchema = object({
  id: tournamentIdSchema,
  name: string(),
  date: iso.date(),
  tableCount: int(),
  scoreEntryMode: scoreEntryModeSchema,
  multiBracketPolicy: multiBracketPolicySchema,
  publicBaseUrl: nullable(string()),
  isPublicBaseUrlCustomized: boolean(),
  tables: array(tableViewSchema),
});

export type TournamentAdminView = z.infer<typeof tournamentAdminViewSchema>;

export const updateTournamentSettingsRequestSchema = object({
  publicBaseUrl: nullable(string()),
});

export type UpdateTournamentSettingsRequest = z.infer<typeof updateTournamentSettingsRequestSchema>;
