import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import {
  type ChangePlayerStatusRequest,
  type ChangePlayerStatusResponse,
  type CreatePlayerRequest,
  type ImportPlayersRequest,
  type ImportPlayersResponse,
  type Player,
  type PlayerListResponse,
  type RegisterPlayerRequest,
  type UpdatePlayerRequest,
  buildAdminPlayerPath,
  buildAdminPlayerRegistrationPath,
  buildAdminPlayerRegistrationsPath,
  buildAdminPlayerStatusPath,
  buildAdminPlayersImportPath,
  buildAdminPlayersPath,
  changePlayerStatusResponseSchema,
  importPlayersResponseSchema,
  playerListResponseSchema,
  playerSchema,
} from '@tablo/contracts';
import type { ApiResult } from '../api/api-failure';
import { emptyResponseSchema, resolveApiResult } from '../api/api-request.helper';

/** Appels HTTP de l'administration des joueurs et de leurs inscriptions. */
@Injectable()
export class PlayerApiService {
  private readonly http = inject(HttpClient);

  list(tournamentId: string): Promise<ApiResult<PlayerListResponse>> {
    return resolveApiResult(
      this.http.get(buildAdminPlayersPath(tournamentId)),
      playerListResponseSchema,
    );
  }

  create(tournamentId: string, request: CreatePlayerRequest): Promise<ApiResult<Player>> {
    return resolveApiResult(
      this.http.post(buildAdminPlayersPath(tournamentId), request),
      playerSchema,
    );
  }

  update(
    tournamentId: string,
    playerId: string,
    request: UpdatePlayerRequest,
  ): Promise<ApiResult<Player>> {
    return resolveApiResult(
      this.http.patch(buildAdminPlayerPath(tournamentId, playerId), request),
      playerSchema,
    );
  }

  remove(tournamentId: string, playerId: string): Promise<ApiResult<null>> {
    return resolveApiResult(
      this.http.delete(buildAdminPlayerPath(tournamentId, playerId)),
      emptyResponseSchema,
    );
  }

  changeStatus(
    tournamentId: string,
    playerId: string,
    request: ChangePlayerStatusRequest,
  ): Promise<ApiResult<ChangePlayerStatusResponse>> {
    return resolveApiResult(
      this.http.put(buildAdminPlayerStatusPath(tournamentId, playerId), request),
      changePlayerStatusResponseSchema,
    );
  }

  register(
    tournamentId: string,
    playerId: string,
    request: RegisterPlayerRequest,
  ): Promise<ApiResult<Player>> {
    return resolveApiResult(
      this.http.post(buildAdminPlayerRegistrationsPath(tournamentId, playerId), request),
      playerSchema,
    );
  }

  unregister(
    tournamentId: string,
    playerId: string,
    bracketId: string,
  ): Promise<ApiResult<Player>> {
    return resolveApiResult(
      this.http.delete(buildAdminPlayerRegistrationPath(tournamentId, playerId, bracketId)),
      playerSchema,
    );
  }

  importRows(
    tournamentId: string,
    request: ImportPlayersRequest,
  ): Promise<ApiResult<ImportPlayersResponse>> {
    return resolveApiResult(
      this.http.post(buildAdminPlayersImportPath(tournamentId), request),
      importPlayersResponseSchema,
    );
  }
}
