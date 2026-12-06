import { object, uuid, type z } from 'zod/mini';

export const tournamentIdSchema = uuid({ version: 'v7' });

export const tournamentRouteParametersSchema = object({ tournamentId: tournamentIdSchema });

export type TournamentId = z.infer<typeof tournamentIdSchema>;
