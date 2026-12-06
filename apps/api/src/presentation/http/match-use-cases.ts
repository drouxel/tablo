import type {
  ActiveTableMatch,
  LiveView,
  PublicMatchView,
  RoomMatchView,
  RoomView,
} from '@tablo/application';
import type { SetScore } from '@tablo/domain';

/** Cas d'usage du cycle de vie des matchs exposés par les routes HTTP, déjà liés à leurs adaptateurs. */
export interface MatchUseCases {
  getRoomView(tournamentId: string): Promise<RoomView>;
  assignMatchToTable(
    tournamentId: string,
    matchId: string,
    tableNumber: number,
  ): Promise<RoomMatchView>;
  cancelMatchCall(tournamentId: string, matchId: string): Promise<RoomMatchView>;
  moveMatchToTable(
    tournamentId: string,
    matchId: string,
    tableNumber: number,
  ): Promise<RoomMatchView>;
  rejectMatchScore(tournamentId: string, matchId: string): Promise<RoomMatchView>;
  validateMatch(
    tournamentId: string,
    matchId: string,
    sets: readonly SetScore[] | undefined,
  ): Promise<RoomMatchView>;
  correctMatchResult(
    tournamentId: string,
    matchId: string,
    sets: readonly SetScore[],
    isInvalidationConfirmed: boolean,
  ): Promise<RoomMatchView>;
  declareMatchForfeit(
    tournamentId: string,
    matchId: string,
    forfeitedPlayerId: string,
  ): Promise<RoomMatchView>;
  getLiveView(tournamentId: string): Promise<LiveView>;
  getActiveTableMatch(tournamentId: string, tableNumber: number): Promise<ActiveTableMatch>;
  getPublicMatch(tournamentId: string, matchId: string): Promise<PublicMatchView>;
  submitMatchScore(
    tournamentId: string,
    matchId: string,
    sets: readonly SetScore[],
  ): Promise<PublicMatchView>;
}
