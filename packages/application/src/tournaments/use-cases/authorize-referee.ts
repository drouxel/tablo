import { UnauthorizedError } from '../errors';
import type { RefereeAccessTokenVerifierPort } from '../ports/security-ports';
import type { TournamentReadPort } from '../ports/tournament-ports';

export interface AuthorizeRefereeDependencies {
  readonly tournamentReadPort: TournamentReadPort;
  readonly accessTokenVerifier: RefereeAccessTokenVerifierPort;
}

/**
 * Autorise l'accès d'administration à un tournoi : le jeton doit être valide, émis pour ce tournoi
 * et pour la version courante du PIN. Lève `UnauthorizedError` sinon.
 */
export async function authorizeReferee(
  dependencies: AuthorizeRefereeDependencies,
  tournamentId: string,
  token: string | undefined,
): Promise<void> {
  const claims =
    token === undefined ? undefined : await dependencies.accessTokenVerifier.verify(token);
  if (claims === undefined || claims.tournamentId !== tournamentId) {
    throw new UnauthorizedError();
  }
  const tournament = await dependencies.tournamentReadPort.findById(tournamentId);
  if (tournament?.refereePinVersion !== claims.refereePinVersion) {
    throw new UnauthorizedError();
  }
}
