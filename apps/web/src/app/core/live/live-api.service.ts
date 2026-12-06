import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { type LiveView, buildLiveViewPath, liveViewSchema } from '@tablo/contracts';
import type { ApiResult } from '../api/api-failure';
import { resolveApiResult } from '../api/api-request.helper';

/** Lecture publique de l'instantané de l'écran live. */
@Injectable()
export class LiveApiService {
  private readonly http = inject(HttpClient);

  loadLiveView(tournamentId: string): Promise<ApiResult<LiveView>> {
    return resolveApiResult(this.http.get(buildLiveViewPath(tournamentId)), liveViewSchema);
  }
}
