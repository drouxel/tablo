import type { FastifyInstance } from 'fastify';
import { extractBearerToken, parseTournamentId } from './request-parsing';

export type AdminRouteRegistrar = (adminScope: FastifyInstance) => void;

export interface AdminAreaOptions {
  authorizeReferee(tournamentId: string, token: string | undefined): Promise<void>;
  readonly registrars: readonly AdminRouteRegistrar[];
}

/** Regroupe les routes réservées au juge-arbitre derrière la vérification du jeton d'accès. */
export function registerAdminArea(server: FastifyInstance, options: AdminAreaOptions): void {
  server.register((adminScope, _options, done) => {
    adminScope.addHook('preHandler', async (request) => {
      await options.authorizeReferee(
        parseTournamentId(request.params),
        extractBearerToken(request),
      );
    });
    options.registrars.forEach((registerRoutes) => registerRoutes(adminScope));
    done();
  });
}
