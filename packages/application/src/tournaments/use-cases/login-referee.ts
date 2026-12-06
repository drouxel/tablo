import { InvalidPinError, TournamentNotFoundError } from '../errors';
import type {
  IssuedAccessToken,
  PinHasherPort,
  RefereeAccessTokenIssuerPort,
} from '../ports/security-ports';
import type { TournamentReadPort } from '../ports/tournament-ports';

export interface LoginRefereeDependencies {
  readonly tournamentReadPort: TournamentReadPort;
  readonly pinHasher: PinHasherPort;
  readonly accessTokenIssuer: RefereeAccessTokenIssuerPort;
}

/** Vérifie le PIN du juge-arbitre et émet un jeton d'accès lié au tournoi. */
export async function loginReferee(
  dependencies: LoginRefereeDependencies,
  tournamentId: string,
  pin: string,
): Promise<IssuedAccessToken> {
  const tournament = await dependencies.tournamentReadPort.findById(tournamentId);
  if (tournament === undefined) {
    throw new TournamentNotFoundError(tournamentId);
  }
  const isPinCorrect = await dependencies.pinHasher.verify(pin, tournament.refereePinHash);
  if (!isPinCorrect) {
    throw new InvalidPinError();
  }
  return dependencies.accessTokenIssuer.issue({
    tournamentId,
    refereePinVersion: tournament.refereePinVersion,
  });
}
