import {
  bracketConfigurationRequestSchema,
  bracketRouteParametersSchema,
  buildAdminBracketPath,
  buildAdminBracketsPath,
  buildAdminGeneratePoolsPath,
  buildAdminMovePlayerPath,
  buildAdminStartBracketPath,
  movePlayerRequestSchema,
  tournamentRouteParametersSchema,
  type BracketListResponse,
} from '@tablo/contracts';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import {
  toBracketConfiguration,
  toBracketDetailResponse,
  toBracketResponse,
} from './competition-response-mappers';
import type { CompetitionUseCases } from './competition-use-cases';
import { parseBody, parseRouteParameters } from './request-parsing';

export function registerBracketRoutes(
  adminScope: FastifyInstance,
  useCases: CompetitionUseCases,
): void {
  registerBracketCollectionRoutes(adminScope, useCases);
  registerBracketItemRoutes(adminScope, useCases);
  registerPoolRoutes(adminScope, useCases);
}

function tournamentIdOf(request: FastifyRequest): string {
  return parseRouteParameters(tournamentRouteParametersSchema, request.params).tournamentId;
}

function bracketParametersOf(request: FastifyRequest) {
  return parseRouteParameters(bracketRouteParametersSchema, request.params);
}

function configurationOf(request: FastifyRequest) {
  return toBracketConfiguration(parseBody(bracketConfigurationRequestSchema, request.body));
}

function registerBracketCollectionRoutes(
  adminScope: FastifyInstance,
  useCases: CompetitionUseCases,
): void {
  adminScope.get(buildAdminBracketsPath(':tournamentId'), async (request) => {
    const response: BracketListResponse = {
      brackets: (await useCases.listBrackets(tournamentIdOf(request))).map(toBracketResponse),
    };
    return response;
  });

  adminScope.post(buildAdminBracketsPath(':tournamentId'), async (request, reply) => {
    const bracket = await useCases.createBracket(tournamentIdOf(request), configurationOf(request));
    return reply.code(201).send(toBracketResponse(bracket));
  });
}

function registerBracketItemRoutes(
  adminScope: FastifyInstance,
  useCases: CompetitionUseCases,
): void {
  const itemPath = buildAdminBracketPath(':tournamentId', ':bracketId');

  adminScope.get(itemPath, async (request) => {
    const { tournamentId, bracketId } = bracketParametersOf(request);
    return toBracketDetailResponse(await useCases.getBracketDetail(tournamentId, bracketId));
  });

  adminScope.patch(itemPath, async (request) => {
    const { tournamentId, bracketId } = bracketParametersOf(request);
    const bracket = await useCases.updateBracket(tournamentId, bracketId, configurationOf(request));
    return toBracketResponse(bracket);
  });

  adminScope.delete(itemPath, async (request, reply) => {
    const { tournamentId, bracketId } = bracketParametersOf(request);
    await useCases.deleteBracket(tournamentId, bracketId);
    return reply.code(204).send();
  });
}

function registerPoolRoutes(adminScope: FastifyInstance, useCases: CompetitionUseCases): void {
  adminScope.post(buildAdminGeneratePoolsPath(':tournamentId', ':bracketId'), async (request) => {
    const { tournamentId, bracketId } = bracketParametersOf(request);
    return toBracketDetailResponse(await useCases.generateBracketPools(tournamentId, bracketId));
  });

  adminScope.post(buildAdminMovePlayerPath(':tournamentId', ':bracketId'), async (request) => {
    const { tournamentId, bracketId } = bracketParametersOf(request);
    const { playerId, targetPoolId } = parseBody(movePlayerRequestSchema, request.body);
    return toBracketDetailResponse(
      await useCases.movePlayerBetweenBracketPools(tournamentId, bracketId, playerId, targetPoolId),
    );
  });

  adminScope.post(buildAdminStartBracketPath(':tournamentId', ':bracketId'), async (request) => {
    const { tournamentId, bracketId } = bracketParametersOf(request);
    return toBracketDetailResponse(await useCases.startBracket(tournamentId, bracketId));
  });
}
