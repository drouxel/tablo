import {
  bracketRouteParametersSchema,
  buildAdminBracketRankingPath,
  buildAdminFinalPhasePath,
  buildAdminPoolTieOrderPath,
  buildAdminRankingsPath,
  poolRouteParametersSchema,
  setPoolTieOrderRequestSchema,
  tournamentRouteParametersSchema,
} from '@tablo/contracts';
import type { FastifyInstance } from 'fastify';
import type { FinalPhaseUseCases } from './final-phase-use-cases';
import { toBracketRankingResponse, toFinalPhaseResponse } from './final-phase-response-mappers';
import { parseBody, parseRouteParameters } from './request-parsing';

/** Routes du juge-arbitre : phase finale d'un tableau, ordre des égalités de poule et classements. */
export function registerFinalPhaseRoutes(
  adminScope: FastifyInstance,
  useCases: FinalPhaseUseCases,
): void {
  const finalPhasePath = buildAdminFinalPhasePath(':tournamentId', ':bracketId');
  const bracketOf = (parameters: unknown) =>
    parseRouteParameters(bracketRouteParametersSchema, parameters);

  adminScope.get(finalPhasePath, async (request) => {
    const { tournamentId, bracketId } = bracketOf(request.params);
    return toFinalPhaseResponse(await useCases.getFinalPhase(tournamentId, bracketId));
  });
  adminScope.post(finalPhasePath, async (request) => {
    const { tournamentId, bracketId } = bracketOf(request.params);
    return toFinalPhaseResponse(await useCases.generateFinalPhase(tournamentId, bracketId));
  });
  adminScope.delete(finalPhasePath, async (request) => {
    const { tournamentId, bracketId } = bracketOf(request.params);
    return toFinalPhaseResponse(await useCases.resetFinalPhase(tournamentId, bracketId));
  });
  registerTieOrderAndRankingRoutes(adminScope, useCases);
}

function registerTieOrderAndRankingRoutes(
  adminScope: FastifyInstance,
  useCases: FinalPhaseUseCases,
): void {
  adminScope.put(
    buildAdminPoolTieOrderPath(':tournamentId', ':bracketId', ':poolId'),
    async (request) => {
      const { tournamentId, bracketId, poolId } = parseRouteParameters(
        poolRouteParametersSchema,
        request.params,
      );
      const { playerIds } = parseBody(setPoolTieOrderRequestSchema, request.body);
      return toFinalPhaseResponse(
        await useCases.setPoolTieOrder(tournamentId, bracketId, poolId, playerIds),
      );
    },
  );
  adminScope.get(buildAdminBracketRankingPath(':tournamentId', ':bracketId'), async (request) => {
    const { tournamentId, bracketId } = parseRouteParameters(
      bracketRouteParametersSchema,
      request.params,
    );
    return toBracketRankingResponse(await useCases.getBracketRanking(tournamentId, bracketId));
  });
  adminScope.get(buildAdminRankingsPath(':tournamentId'), async (request) => {
    const { tournamentId } = parseRouteParameters(tournamentRouteParametersSchema, request.params);
    const rankings = await useCases.getTournamentRankings(tournamentId);
    return { brackets: rankings.map(toBracketRankingResponse) };
  });
}
