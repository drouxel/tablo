import type {
  CreateTournamentCommand,
  CreatedTournament,
  IssuedAccessToken,
  TournamentAdminView,
  TournamentPublicInfo,
} from '@tablo/application';

/** Cas d'usage exposés par les routes HTTP, déjà liés à leurs adaptateurs. */
export interface TournamentUseCases {
  createTournament(command: CreateTournamentCommand): Promise<CreatedTournament>;
  loginReferee(tournamentId: string, pin: string): Promise<IssuedAccessToken>;
  authorizeReferee(tournamentId: string, token: string | undefined): Promise<void>;
  getTournamentPublicInfo(tournamentId: string): Promise<TournamentPublicInfo>;
  getTournamentAdminView(tournamentId: string): Promise<TournamentAdminView>;
  updateTournamentPublicBaseUrl(
    tournamentId: string,
    publicBaseUrl: string | null,
  ): Promise<TournamentAdminView>;
}
