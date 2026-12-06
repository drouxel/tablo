import { object, string, uuid } from 'zod/mini';
import { tournamentIdSchema } from './tournament-id';

export const entityIdSchema = uuid({ version: 'v7' });

export const playerRouteParametersSchema = object({
  tournamentId: tournamentIdSchema,
  playerId: entityIdSchema,
});

export const playerRegistrationRouteParametersSchema = object({
  tournamentId: tournamentIdSchema,
  playerId: entityIdSchema,
  bracketId: entityIdSchema,
});

export const bracketRouteParametersSchema = object({
  tournamentId: tournamentIdSchema,
  bracketId: entityIdSchema,
});

export const matchRouteParametersSchema = object({
  tournamentId: tournamentIdSchema,
  matchId: entityIdSchema,
});

export const tableRouteParametersSchema = object({
  tournamentId: tournamentIdSchema,
  tableNumber: string(),
});

export const poolRouteParametersSchema = object({
  tournamentId: tournamentIdSchema,
  bracketId: entityIdSchema,
  poolId: entityIdSchema,
});
