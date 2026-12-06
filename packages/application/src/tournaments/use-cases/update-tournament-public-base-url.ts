import { normalizePublicBaseUrl } from '@tablo/domain';
import { InvalidPublicBaseUrlError, TournamentNotFoundError } from '../errors';
import type { TournamentWritePort } from '../ports/tournament-ports';
import {
  getTournamentAdminView,
  type TournamentAdminView,
  type TournamentAdminViewDependencies,
} from './get-tournament-views';

export interface UpdatePublicBaseUrlDependencies extends TournamentAdminViewDependencies {
  readonly tournamentWritePort: TournamentWritePort;
}

/** Remplace l'URL de base des QR codes ; `null` rétablit l'URL par défaut de l'instance. */
export async function updateTournamentPublicBaseUrl(
  dependencies: UpdatePublicBaseUrlDependencies,
  tournamentId: string,
  publicBaseUrl: string | null,
): Promise<TournamentAdminView> {
  const normalizedUrl = publicBaseUrl === null ? null : normalizePublicBaseUrl(publicBaseUrl);
  if (publicBaseUrl !== null && normalizedUrl === null) {
    throw new InvalidPublicBaseUrlError(publicBaseUrl);
  }
  if ((await dependencies.tournamentReadPort.findById(tournamentId)) === undefined) {
    throw new TournamentNotFoundError(tournamentId);
  }
  await dependencies.tournamentWritePort.updatePublicBaseUrl(tournamentId, normalizedUrl);
  return getTournamentAdminView(dependencies, tournamentId);
}
