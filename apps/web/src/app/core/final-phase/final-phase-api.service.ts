import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import {
  type FinalPhase,
  buildAdminFinalPhasePath,
  buildAdminPoolTieOrderPath,
  finalPhaseSchema,
} from '@tablo/contracts';
import type { ApiResult } from '../api/api-failure';
import { resolveApiResult } from '../api/api-request.helper';

/** Appels HTTP de la phase finale : lecture, génération, annulation et ordre des égalités. */
@Injectable()
export class FinalPhaseApiService {
  private readonly http = inject(HttpClient);

  get(tournamentId: string, bracketId: string): Promise<ApiResult<FinalPhase>> {
    return resolveApiResult(
      this.http.get(buildAdminFinalPhasePath(tournamentId, bracketId)),
      finalPhaseSchema,
    );
  }

  generate(tournamentId: string, bracketId: string): Promise<ApiResult<FinalPhase>> {
    return resolveApiResult(
      this.http.post(buildAdminFinalPhasePath(tournamentId, bracketId), null),
      finalPhaseSchema,
    );
  }

  reset(tournamentId: string, bracketId: string): Promise<ApiResult<FinalPhase>> {
    return resolveApiResult(
      this.http.delete(buildAdminFinalPhasePath(tournamentId, bracketId)),
      finalPhaseSchema,
    );
  }

  setTieOrder(
    tournamentId: string,
    bracketId: string,
    poolId: string,
    playerIds: readonly string[],
  ): Promise<ApiResult<FinalPhase>> {
    return resolveApiResult(
      this.http.put(buildAdminPoolTieOrderPath(tournamentId, bracketId, poolId), { playerIds }),
      finalPhaseSchema,
    );
  }
}
