import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import {
  API_ERROR_CODES,
  type TournamentPublicInfo,
  buildTournamentPath,
  tournamentPublicInfoSchema,
} from '@tablo/contracts';
import { describeGenericFailure, isApiFailureWithCode } from '../api/api-failure.helper';
import type { ApiFailure } from '../api/api-failure';
import { resolveApiResult } from '../api/api-request.helper';

export type PublicTournamentStatus = 'idle' | 'loading' | 'ready' | 'not-found' | 'error';

/** Charge et conserve les informations publiques du tournoi suivi. */
@Injectable()
export class PublicTournamentStore {
  private readonly http = inject(HttpClient);
  private readonly tournamentState = signal<TournamentPublicInfo | null>(null);
  private readonly statusState = signal<PublicTournamentStatus>('idle');
  private readonly failureState = signal<ApiFailure | null>(null);
  private requestedTournamentId: string | null = null;

  readonly tournament = this.tournamentState.asReadonly();
  readonly status = this.statusState.asReadonly();
  readonly failureMessage = computed(() =>
    describeGenericFailure(this.failureState() ?? { kind: 'unexpected' }),
  );

  /** Charge le tournoi ; sans effet s'il est déjà chargé ou en cours de chargement. */
  async load(tournamentId: string): Promise<void> {
    const isAlreadyRequested =
      this.requestedTournamentId === tournamentId &&
      (this.statusState() === 'loading' || this.statusState() === 'ready');
    if (!isAlreadyRequested) {
      await this.fetch(tournamentId);
    }
  }

  /** Relance le chargement après un échec. */
  async retry(): Promise<void> {
    if (this.requestedTournamentId !== null) {
      await this.fetch(this.requestedTournamentId);
    }
  }

  private async fetch(tournamentId: string): Promise<void> {
    this.requestedTournamentId = tournamentId;
    this.tournamentState.set(null);
    this.statusState.set('loading');
    this.failureState.set(null);
    const result = await resolveApiResult(
      this.http.get(buildTournamentPath(tournamentId)),
      tournamentPublicInfoSchema,
    );
    if (this.requestedTournamentId !== tournamentId) {
      return;
    }
    if (result.isOk) {
      this.tournamentState.set(result.value);
      this.statusState.set('ready');
      return;
    }
    this.failureState.set(result.failure);
    const isNotFound = isApiFailureWithCode(result.failure, API_ERROR_CODES.tournamentNotFound);
    this.statusState.set(isNotFound ? 'not-found' : 'error');
  }
}
