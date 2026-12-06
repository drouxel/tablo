import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import {
  type BracketRanking,
  type TournamentRankings,
  bracketRankingSchema,
  buildAdminBracketRankingPath,
  buildAdminRankingsPath,
  tournamentRankingsSchema,
} from '@tablo/contracts';
import type { ApiResult } from '../api/api-failure';
import { resolveApiResult } from '../api/api-request.helper';

/** Appels HTTP des classements finaux. */
@Injectable()
export class RankingApiService {
  private readonly http = inject(HttpClient);

  getBracketRanking(tournamentId: string, bracketId: string): Promise<ApiResult<BracketRanking>> {
    return resolveApiResult(
      this.http.get(buildAdminBracketRankingPath(tournamentId, bracketId)),
      bracketRankingSchema,
    );
  }

  getRankings(tournamentId: string): Promise<ApiResult<TournamentRankings>> {
    return resolveApiResult(
      this.http.get(buildAdminRankingsPath(tournamentId)),
      tournamentRankingsSchema,
    );
  }
}
