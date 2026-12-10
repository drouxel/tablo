import {
  buildAdminPlayerPath,
  buildAdminPlayerRegistrationPath,
  buildAdminPlayerRegistrationsPath,
  buildAdminPlayerStatusPath,
  buildAdminPlayersImportPath,
  buildAdminPlayersPath,
  changePlayerStatusRequestSchema,
  createPlayerRequestSchema,
  importPlayersRequestSchema,
  playerRegistrationRouteParametersSchema,
  playerRouteParametersSchema,
  registerPlayerRequestSchema,
  tournamentRouteParametersSchema,
  updatePlayerRequestSchema,
  type ChangePlayerStatusResponse,
  type PlayerListResponse,
} from '@tablo/contracts';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { toPlayerResponse } from './competition-response-mappers';
import type { CompetitionUseCases } from './competition-use-cases';
import { parseBody, parseRouteParameters } from './request-parsing';

export function registerPlayerRoutes(
  adminScope: FastifyInstance,
  useCases: CompetitionUseCases,
): void {
  registerPlayerCollectionRoutes(adminScope, useCases);
  registerPlayerItemRoutes(adminScope, useCases);
  registerPlayerStatusRoute(adminScope, useCases);
  registerRegistrationRoutes(adminScope, useCases);
}

function tournamentIdOf(request: FastifyRequest): string {
  return parseRouteParameters(tournamentRouteParametersSchema, request.params).tournamentId;
}

function playerParametersOf(request: FastifyRequest) {
  return parseRouteParameters(playerRouteParametersSchema, request.params);
}

function registerPlayerCollectionRoutes(
  adminScope: FastifyInstance,
  useCases: CompetitionUseCases,
): void {
  adminScope.get(buildAdminPlayersPath(':tournamentId'), async (request) => {
    const response: PlayerListResponse = {
      players: (await useCases.listPlayers(tournamentIdOf(request))).map(toPlayerResponse),
    };
    return response;
  });

  adminScope.post(buildAdminPlayersPath(':tournamentId'), async (request, reply) => {
    const input = parseBody(createPlayerRequestSchema, request.body);
    const player = await useCases.createPlayer(tournamentIdOf(request), input);
    return reply.code(201).send(toPlayerResponse(player));
  });

  adminScope.post(buildAdminPlayersImportPath(':tournamentId'), async (request) => {
    const { rows, shouldForcePolicyConflicts } = parseBody(
      importPlayersRequestSchema,
      request.body,
    );
    return useCases.importPlayers(
      tournamentIdOf(request),
      rows,
      shouldForcePolicyConflicts ?? false,
    );
  });
}

function registerPlayerItemRoutes(
  adminScope: FastifyInstance,
  useCases: CompetitionUseCases,
): void {
  const path = buildAdminPlayerPath(':tournamentId', ':playerId');

  adminScope.patch(path, async (request) => {
    const { tournamentId, playerId } = playerParametersOf(request);
    const input = parseBody(updatePlayerRequestSchema, request.body);
    return toPlayerResponse(await useCases.updatePlayer(tournamentId, playerId, input));
  });

  adminScope.delete(path, async (request, reply) => {
    const { tournamentId, playerId } = playerParametersOf(request);
    await useCases.deletePlayer(tournamentId, playerId);
    return reply.code(204).send();
  });
}

function registerPlayerStatusRoute(
  adminScope: FastifyInstance,
  useCases: CompetitionUseCases,
): void {
  adminScope.put(buildAdminPlayerStatusPath(':tournamentId', ':playerId'), async (request) => {
    const { tournamentId, playerId } = playerParametersOf(request);
    const { globalStatus } = parseBody(changePlayerStatusRequestSchema, request.body);
    const change = await useCases.changePlayerStatus(tournamentId, playerId, globalStatus);
    const response: ChangePlayerStatusResponse = {
      player: toPlayerResponse(change.player),
      forfeitCascade: { awardedMatchCount: change.forfeitCascade.awardedMatchCount },
    };
    return response;
  });
}

function registerRegistrationRoutes(
  adminScope: FastifyInstance,
  useCases: CompetitionUseCases,
): void {
  adminScope.post(
    buildAdminPlayerRegistrationsPath(':tournamentId', ':playerId'),
    async (request) => {
      const { tournamentId, playerId } = playerParametersOf(request);
      const { bracketId, shouldForce } = parseBody(registerPlayerRequestSchema, request.body);
      return toPlayerResponse(
        await useCases.registerPlayer(tournamentId, playerId, bracketId, shouldForce ?? false),
      );
    },
  );

  adminScope.delete(
    buildAdminPlayerRegistrationPath(':tournamentId', ':playerId', ':bracketId'),
    async (request) => {
      const { tournamentId, playerId, bracketId } = parseRouteParameters(
        playerRegistrationRouteParametersSchema,
        request.params,
      );
      return toPlayerResponse(await useCases.unregisterPlayer(tournamentId, playerId, bracketId));
    },
  );
}
