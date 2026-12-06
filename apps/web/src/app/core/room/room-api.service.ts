import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import {
  type MatchAdminAction,
  type RoomMatch,
  type RoomView,
  type SetScoreResponse,
  buildAdminMatchActionPath,
  buildAdminRoomPath,
  roomMatchSchema,
  roomViewSchema,
} from '@tablo/contracts';
import type { ApiResult } from '../api/api-failure';
import { resolveApiResult } from '../api/api-request.helper';

/** Appels HTTP de la salle : lecture de l'état et actions du juge-arbitre sur les matchs. */
@Injectable()
export class RoomApiService {
  private readonly http = inject(HttpClient);

  getRoom(tournamentId: string): Promise<ApiResult<RoomView>> {
    return resolveApiResult(this.http.get(buildAdminRoomPath(tournamentId)), roomViewSchema);
  }

  assign(
    tournamentId: string,
    matchId: string,
    tableNumber: number,
  ): Promise<ApiResult<RoomMatch>> {
    return this.post(tournamentId, matchId, 'assign', { tableNumber });
  }

  unassign(tournamentId: string, matchId: string): Promise<ApiResult<RoomMatch>> {
    return this.post(tournamentId, matchId, 'unassign', null);
  }

  move(tournamentId: string, matchId: string, tableNumber: number): Promise<ApiResult<RoomMatch>> {
    return this.post(tournamentId, matchId, 'move', { tableNumber });
  }

  rejectScore(tournamentId: string, matchId: string): Promise<ApiResult<RoomMatch>> {
    return this.post(tournamentId, matchId, 'reject-score', null);
  }

  validate(
    tournamentId: string,
    matchId: string,
    sets: readonly SetScoreResponse[] | null,
  ): Promise<ApiResult<RoomMatch>> {
    return this.post(tournamentId, matchId, 'validate', sets === null ? {} : { sets });
  }

  correct(
    tournamentId: string,
    matchId: string,
    sets: readonly SetScoreResponse[],
    hasConfirmedInvalidation = false,
  ): Promise<ApiResult<RoomMatch>> {
    const body = hasConfirmedInvalidation ? { sets, confirmInvalidation: true } : { sets };
    return this.post(tournamentId, matchId, 'correct', body);
  }

  forfeit(
    tournamentId: string,
    matchId: string,
    forfeitedPlayerId: string,
  ): Promise<ApiResult<RoomMatch>> {
    return this.post(tournamentId, matchId, 'forfeit', { forfeitedPlayerId });
  }

  private post(
    tournamentId: string,
    matchId: string,
    action: MatchAdminAction,
    body: unknown,
  ): Promise<ApiResult<RoomMatch>> {
    return resolveApiResult(
      this.http.post(buildAdminMatchActionPath(tournamentId, matchId, action), body),
      roomMatchSchema,
    );
  }
}
