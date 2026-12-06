import type { TournamentAdminView } from '@tablo/application';
import {
  CREATE_TOURNAMENT_PATH,
  CREATION_KEY_HEADER,
  INSTANCE_INFO_PATH,
  buildAdminLoginPath,
  buildAdminSettingsPath,
  buildAdminTournamentPath,
  buildTournamentPath,
  createTournamentRequestSchema,
  refereeLoginRequestSchema,
  updateTournamentSettingsRequestSchema,
  type AccessTokenResponse,
  type CreateTournamentResponse,
  type InstanceInfo,
  type TournamentAdminView as TournamentAdminViewResponse,
} from '@tablo/contracts';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { createHash, timingSafeEqual } from 'node:crypto';
import { CreationKeyInvalidError } from './http-errors';
import { parseBody, parseTournamentId } from './request-parsing';
import type { TournamentUseCases } from './tournament-use-cases';

export interface RateLimitSetting {
  readonly maximumRequests: number;
  readonly timeWindowMilliseconds: number;
}

export interface TournamentRoutesOptions {
  readonly useCases: TournamentUseCases;
  readonly instanceCreationKey: string | undefined;
  readonly creationRateLimit: RateLimitSetting;
  readonly loginRateLimit: RateLimitSetting;
}

export function registerTournamentRoutes(
  server: FastifyInstance,
  options: TournamentRoutesOptions,
): void {
  registerPublicRoutes(server, options);
  registerLoginRoute(server, options);
}

/** Routes d'administration du tournoi lui-même : vue complète et réglages. */
export function registerTournamentAdminRoutes(
  adminScope: FastifyInstance,
  useCases: TournamentUseCases,
): void {
  adminScope.get(buildAdminTournamentPath(':tournamentId'), async (request) => {
    const tournamentId = parseTournamentId(request.params);
    return toAdminViewResponse(await useCases.getTournamentAdminView(tournamentId));
  });

  adminScope.patch(buildAdminSettingsPath(':tournamentId'), async (request) => {
    const tournamentId = parseTournamentId(request.params);
    const { publicBaseUrl } = parseBody(updateTournamentSettingsRequestSchema, request.body);
    return toAdminViewResponse(
      await useCases.updateTournamentPublicBaseUrl(tournamentId, publicBaseUrl),
    );
  });
}

function registerPublicRoutes(server: FastifyInstance, options: TournamentRoutesOptions): void {
  const { useCases } = options;

  server.get(INSTANCE_INFO_PATH, () => {
    const instanceInfo: InstanceInfo = {
      isCreationKeyRequired: options.instanceCreationKey !== undefined,
    };
    return instanceInfo;
  });

  server.post(
    CREATE_TOURNAMENT_PATH,
    { config: { rateLimit: toRateLimitConfig(options.creationRateLimit) } },
    async (request, reply) => {
      assertCreationKey(options.instanceCreationKey, request.headers[CREATION_KEY_HEADER]);
      const created = await useCases.createTournament(
        parseBody(createTournamentRequestSchema, request.body),
      );
      const response: CreateTournamentResponse = {
        tournamentId: created.tournamentId,
        accessToken: created.accessToken.token,
        expiresAt: created.accessToken.expiresAt.toISOString(),
      };
      return reply.code(201).send(response);
    },
  );

  server.get(buildTournamentPath(':tournamentId'), async (request) =>
    useCases.getTournamentPublicInfo(parseTournamentId(request.params)),
  );
}

function registerLoginRoute(server: FastifyInstance, options: TournamentRoutesOptions): void {
  server.post(
    buildAdminLoginPath(':tournamentId'),
    {
      config: {
        rateLimit: {
          ...toRateLimitConfig(options.loginRateLimit),
          keyGenerator: (request: FastifyRequest) =>
            `${request.ip}:${String((request.params as Record<string, unknown>)['tournamentId'])}`,
        },
      },
    },
    async (request) => {
      const tournamentId = parseTournamentId(request.params);
      const { pin } = parseBody(refereeLoginRequestSchema, request.body);
      const issued = await options.useCases.loginReferee(tournamentId, pin);
      const response: AccessTokenResponse = {
        accessToken: issued.token,
        expiresAt: issued.expiresAt.toISOString(),
      };
      return response;
    },
  );
}

function toAdminViewResponse(view: TournamentAdminView): TournamentAdminViewResponse {
  return { ...view, tables: view.tables.map((table) => ({ ...table })) };
}

function toRateLimitConfig(setting: RateLimitSetting): { max: number; timeWindow: number } {
  return { max: setting.maximumRequests, timeWindow: setting.timeWindowMilliseconds };
}

function assertCreationKey(
  expectedKey: string | undefined,
  providedKey: string | string[] | undefined,
): void {
  if (expectedKey === undefined) {
    return;
  }
  if (typeof providedKey !== 'string' || !areKeysEqual(expectedKey, providedKey)) {
    throw new CreationKeyInvalidError();
  }
}

function areKeysEqual(expectedKey: string, providedKey: string): boolean {
  const digest = (key: string) => createHash('sha256').update(key).digest();
  return timingSafeEqual(digest(expectedKey), digest(providedKey));
}
