import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import {
  CREATE_TOURNAMENT_PATH,
  CREATION_KEY_HEADER,
  type CreateTournamentRequest,
  type CreateTournamentResponse,
  INSTANCE_INFO_PATH,
  type InstanceInfo,
  createTournamentResponseSchema,
  instanceInfoSchema,
} from '@tablo/contracts';
import type { ApiResult } from '../api/api-failure';
import { resolveApiResult } from '../api/api-request.helper';
import { RefereeSessionStore } from '../auth/referee-session.store';

@Injectable()
export class TournamentCreationService {
  private readonly http = inject(HttpClient);
  private readonly sessionStore = inject(RefereeSessionStore);

  fetchInstanceInfo(): Promise<ApiResult<InstanceInfo>> {
    return resolveApiResult(this.http.get(INSTANCE_INFO_PATH), instanceInfoSchema);
  }

  /** Crée le tournoi et ouvre la session du juge-arbitre avec le jeton reçu. */
  async createTournament(
    request: CreateTournamentRequest,
    creationKey: string | null,
  ): Promise<ApiResult<CreateTournamentResponse>> {
    const headers = creationKey === null ? {} : { [CREATION_KEY_HEADER]: creationKey };
    const result = await resolveApiResult(
      this.http.post(CREATE_TOURNAMENT_PATH, request, { headers }),
      createTournamentResponseSchema,
    );
    if (result.isOk) {
      this.sessionStore.start(result.value);
    }
    return result;
  }
}
