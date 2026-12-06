import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import {
  type AccessTokenResponse,
  accessTokenResponseSchema,
  buildAdminLoginPath,
} from '@tablo/contracts';
import type { ApiResult } from '../api/api-failure';
import { resolveApiResult } from '../api/api-request.helper';
import { RefereeSessionStore } from './referee-session.store';

@Injectable()
export class RefereeAuthService {
  private readonly http = inject(HttpClient);
  private readonly sessionStore = inject(RefereeSessionStore);

  /** Ouvre la session du juge-arbitre avec son code PIN. */
  async login(tournamentId: string, pin: string): Promise<ApiResult<AccessTokenResponse>> {
    const result = await resolveApiResult(
      this.http.post(buildAdminLoginPath(tournamentId), { pin }),
      accessTokenResponseSchema,
    );
    if (result.isOk) {
      this.sessionStore.start({ tournamentId, ...result.value });
    }
    return result;
  }
}
