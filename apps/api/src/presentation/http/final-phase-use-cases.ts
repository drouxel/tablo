import type { BracketRankingView, FinalPhaseView } from '@tablo/application';

/** Cas d'usage de la phase finale, des classements et des égalités de poule, déjà liés à leurs adaptateurs. */
export interface FinalPhaseUseCases {
  getFinalPhase(tournamentId: string, bracketId: string): Promise<FinalPhaseView>;
  generateFinalPhase(tournamentId: string, bracketId: string): Promise<FinalPhaseView>;
  resetFinalPhase(tournamentId: string, bracketId: string): Promise<FinalPhaseView>;
  setPoolTieOrder(
    tournamentId: string,
    bracketId: string,
    poolId: string,
    playerIds: readonly string[],
  ): Promise<FinalPhaseView>;
  getBracketRanking(tournamentId: string, bracketId: string): Promise<BracketRankingView>;
  getTournamentRankings(tournamentId: string): Promise<BracketRankingView[]>;
}
