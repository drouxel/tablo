import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import {
  type PublicMatchView,
  type SetScoreResponse,
  activeTableMatchResponseSchema,
  buildActiveTableMatchPath,
  buildPublicMatchPath,
  buildSubmitScorePath,
  publicMatchViewSchema,
} from '@tablo/contracts';
import type { ApiResult } from '../api/api-failure';
import { resolveApiResult } from '../api/api-request.helper';

/** Appels HTTP publics d'un match : lecture par table ou par identifiant, envoi du score. */
@Injectable()
export class PublicMatchApiService {
  private readonly http = inject(HttpClient);

  async loadActiveTableMatch(
    tournamentId: string,
    tableNumber: number,
  ): Promise<ApiResult<PublicMatchView | null>> {
    const result = await resolveApiResult(
      this.http.get(buildActiveTableMatchPath(tournamentId, tableNumber)),
      activeTableMatchResponseSchema,
    );
    return result.isOk ? { isOk: true, value: result.value.match } : result;
  }

  loadMatch(tournamentId: string, matchId: string): Promise<ApiResult<PublicMatchView>> {
    return resolveApiResult(
      this.http.get(buildPublicMatchPath(tournamentId, matchId)),
      publicMatchViewSchema,
    );
  }

  submitScore(
    tournamentId: string,
    matchId: string,
    sets: readonly SetScoreResponse[],
  ): Promise<ApiResult<PublicMatchView>> {
    return resolveApiResult(
      this.http.post(buildSubmitScorePath(tournamentId, matchId), { sets }),
      publicMatchViewSchema,
    );
  }
}
