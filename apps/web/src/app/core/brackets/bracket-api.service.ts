import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import {
  type Bracket,
  type BracketConfigurationRequest,
  type BracketDetail,
  type BracketListResponse,
  type MovePlayerRequest,
  bracketDetailSchema,
  bracketListResponseSchema,
  bracketSchema,
  buildAdminBracketPath,
  buildAdminBracketsPath,
  buildAdminGeneratePoolsPath,
  buildAdminMovePlayerPath,
  buildAdminStartBracketPath,
} from '@tablo/contracts';
import type { ApiResult } from '../api/api-failure';
import { emptyResponseSchema, resolveApiResult } from '../api/api-request.helper';

/** Appels HTTP de l'administration des tableaux et de leurs poules. */
@Injectable()
export class BracketApiService {
  private readonly http = inject(HttpClient);

  list(tournamentId: string): Promise<ApiResult<BracketListResponse>> {
    return resolveApiResult(
      this.http.get(buildAdminBracketsPath(tournamentId)),
      bracketListResponseSchema,
    );
  }

  create(tournamentId: string, request: BracketConfigurationRequest): Promise<ApiResult<Bracket>> {
    return resolveApiResult(
      this.http.post(buildAdminBracketsPath(tournamentId), request),
      bracketSchema,
    );
  }

  get(tournamentId: string, bracketId: string): Promise<ApiResult<BracketDetail>> {
    return resolveApiResult(
      this.http.get(buildAdminBracketPath(tournamentId, bracketId)),
      bracketDetailSchema,
    );
  }

  update(
    tournamentId: string,
    bracketId: string,
    request: BracketConfigurationRequest,
  ): Promise<ApiResult<Bracket>> {
    return resolveApiResult(
      this.http.patch(buildAdminBracketPath(tournamentId, bracketId), request),
      bracketSchema,
    );
  }

  remove(tournamentId: string, bracketId: string): Promise<ApiResult<null>> {
    return resolveApiResult(
      this.http.delete(buildAdminBracketPath(tournamentId, bracketId)),
      emptyResponseSchema,
    );
  }

  generatePools(tournamentId: string, bracketId: string): Promise<ApiResult<BracketDetail>> {
    return resolveApiResult(
      this.http.post(buildAdminGeneratePoolsPath(tournamentId, bracketId), null),
      bracketDetailSchema,
    );
  }

  movePlayer(
    tournamentId: string,
    bracketId: string,
    request: MovePlayerRequest,
  ): Promise<ApiResult<BracketDetail>> {
    return resolveApiResult(
      this.http.post(buildAdminMovePlayerPath(tournamentId, bracketId), request),
      bracketDetailSchema,
    );
  }

  start(tournamentId: string, bracketId: string): Promise<ApiResult<BracketDetail>> {
    return resolveApiResult(
      this.http.post(buildAdminStartBracketPath(tournamentId, bracketId), null),
      bracketDetailSchema,
    );
  }
}
