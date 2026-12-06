import {
  assignMatchRequestSchema,
  buildActiveTableMatchPath,
  buildAdminMatchActionPath,
  buildAdminRoomPath,
  buildLiveViewPath,
  buildPublicMatchPath,
  buildSubmitScorePath,
  correctMatchRequestSchema,
  declareForfeitRequestSchema,
  matchRouteParametersSchema,
  submitScoreRequestSchema,
  tableRouteParametersSchema,
  tournamentRouteParametersSchema,
  validateMatchRequestSchema,
  type MatchAdminAction,
} from '@tablo/contracts';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { InvalidRequestError } from './http-errors';
import type { MatchUseCases } from './match-use-cases';
import {
  toActiveTableMatchResponse,
  toLiveViewResponse,
  toPublicMatchResponse,
  toRoomMatchResponse,
  toRoomViewResponse,
} from './match-response-mappers';
import { parseBody, parseRouteParameters } from './request-parsing';
import type { RateLimitSetting } from './register-tournament-routes';

export interface PublicMatchRoutesOptions {
  readonly useCases: MatchUseCases;
  readonly submitScoreRateLimit: RateLimitSetting;
}

function matchParametersOf(request: FastifyRequest) {
  return parseRouteParameters(matchRouteParametersSchema, request.params);
}

/** Routes publiques des joueurs : match d'une table, match par identifiant, soumission d'un score. */
export function registerPublicMatchRoutes(
  server: FastifyInstance,
  options: PublicMatchRoutesOptions,
): void {
  const { useCases } = options;

  server.get(buildActiveTableMatchPath(':tournamentId', ':tableNumber'), async (request) => {
    const parameters = parseRouteParameters(tableRouteParametersSchema, request.params);
    const tableNumber = parseTableNumber(parameters.tableNumber);
    return toActiveTableMatchResponse(
      await useCases.getActiveTableMatch(parameters.tournamentId, tableNumber),
    );
  });

  server.get(buildLiveViewPath(':tournamentId'), async (request) => {
    const { tournamentId } = parseRouteParameters(tournamentRouteParametersSchema, request.params);
    return toLiveViewResponse(await useCases.getLiveView(tournamentId));
  });

  server.get(buildPublicMatchPath(':tournamentId', ':matchId'), async (request) => {
    const { tournamentId, matchId } = matchParametersOf(request);
    return toPublicMatchResponse(await useCases.getPublicMatch(tournamentId, matchId));
  });

  registerSubmitScoreRoute(server, options);
}

function registerSubmitScoreRoute(
  server: FastifyInstance,
  options: PublicMatchRoutesOptions,
): void {
  const { maximumRequests, timeWindowMilliseconds } = options.submitScoreRateLimit;
  server.post(
    buildSubmitScorePath(':tournamentId', ':matchId'),
    { config: { rateLimit: { max: maximumRequests, timeWindow: timeWindowMilliseconds } } },
    async (request) => {
      const { tournamentId, matchId } = matchParametersOf(request);
      const { sets } = parseBody(submitScoreRequestSchema, request.body);
      return toPublicMatchResponse(
        await options.useCases.submitMatchScore(tournamentId, matchId, sets),
      );
    },
  );
}

/** Routes du juge-arbitre : photographie de la salle et actions sur les matchs. */
export function registerRoomRoutes(adminScope: FastifyInstance, useCases: MatchUseCases): void {
  adminScope.get(buildAdminRoomPath(':tournamentId'), async (request) => {
    const { tournamentId } = parseRouteParameters(tournamentRouteParametersSchema, request.params);
    return toRoomViewResponse(await useCases.getRoomView(tournamentId));
  });
  registerTableActions(adminScope, useCases);
  registerScoreActions(adminScope, useCases);
}

function registerMatchAction(
  adminScope: FastifyInstance,
  action: MatchAdminAction,
  handle: (request: FastifyRequest, tournamentId: string, matchId: string) => Promise<unknown>,
): void {
  adminScope.post(
    buildAdminMatchActionPath(':tournamentId', ':matchId', action),
    async (request) => {
      const { tournamentId, matchId } = matchParametersOf(request);
      return handle(request, tournamentId, matchId);
    },
  );
}

function registerTableActions(adminScope: FastifyInstance, useCases: MatchUseCases): void {
  registerMatchAction(adminScope, 'assign', async (request, tournamentId, matchId) => {
    const { tableNumber } = parseBody(assignMatchRequestSchema, request.body);
    return toRoomMatchResponse(
      await useCases.assignMatchToTable(tournamentId, matchId, tableNumber),
    );
  });
  registerMatchAction(adminScope, 'unassign', async (_request, tournamentId, matchId) =>
    toRoomMatchResponse(await useCases.cancelMatchCall(tournamentId, matchId)),
  );
  registerMatchAction(adminScope, 'move', async (request, tournamentId, matchId) => {
    const { tableNumber } = parseBody(assignMatchRequestSchema, request.body);
    return toRoomMatchResponse(await useCases.moveMatchToTable(tournamentId, matchId, tableNumber));
  });
}

function registerScoreActions(adminScope: FastifyInstance, useCases: MatchUseCases): void {
  registerMatchAction(adminScope, 'reject-score', async (_request, tournamentId, matchId) =>
    toRoomMatchResponse(await useCases.rejectMatchScore(tournamentId, matchId)),
  );
  registerMatchAction(adminScope, 'validate', async (request, tournamentId, matchId) => {
    const { sets } = parseBody(validateMatchRequestSchema, request.body ?? {});
    return toRoomMatchResponse(await useCases.validateMatch(tournamentId, matchId, sets));
  });
  registerMatchAction(adminScope, 'correct', async (request, tournamentId, matchId) => {
    const body = parseBody(correctMatchRequestSchema, request.body);
    return toRoomMatchResponse(
      await useCases.correctMatchResult(
        tournamentId,
        matchId,
        body.sets,
        body.confirmInvalidation === true,
      ),
    );
  });
  registerMatchAction(adminScope, 'forfeit', async (request, tournamentId, matchId) => {
    const { forfeitedPlayerId } = parseBody(declareForfeitRequestSchema, request.body);
    return toRoomMatchResponse(
      await useCases.declareMatchForfeit(tournamentId, matchId, forfeitedPlayerId),
    );
  });
}

function parseTableNumber(text: string): number {
  const tableNumber = Number(text);
  if (!Number.isInteger(tableNumber) || tableNumber < 1) {
    throw new InvalidRequestError();
  }
  return tableNumber;
}
