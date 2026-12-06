import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import {
  API_ERROR_CODES,
  type TournamentAdminView,
  buildAdminSettingsPath,
  buildAdminTournamentPath,
  tournamentAdminViewSchema,
} from '@tablo/contracts';
import type { ApiFailure, ApiResult } from '../api/api-failure';
import { describeGenericFailure, isApiFailureWithCode } from '../api/api-failure.helper';
import { resolveApiResult } from '../api/api-request.helper';

export type AdminTournamentStatus = 'idle' | 'loading' | 'ready' | 'not-found' | 'error';

/** Charge et met à jour la vue d'administration du tournoi ouvert par le juge-arbitre. */
@Injectable()
export class AdminTournamentStore {
  private readonly http = inject(HttpClient);
  private readonly viewState = signal<TournamentAdminView | null>(null);
  private readonly statusState = signal<AdminTournamentStatus>('idle');
  private readonly failureState = signal<ApiFailure | null>(null);
  private requestedTournamentId: string | null = null;

  readonly view = this.viewState.asReadonly();
  readonly status = this.statusState.asReadonly();
  readonly failureMessage = computed(() =>
    describeGenericFailure(this.failureState() ?? { kind: 'unexpected' }),
  );

  /** Charge la vue ; sans effet si elle est déjà chargée ou en cours de chargement. */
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

  /** Enregistre l'URL de base des QR codes ; `null` rétablit l'URL par défaut de l'instance. */
  async updatePublicBaseUrl(
    tournamentId: string,
    publicBaseUrl: string | null,
  ): Promise<ApiResult<TournamentAdminView>> {
    const result = await resolveApiResult(
      this.http.patch(buildAdminSettingsPath(tournamentId), { publicBaseUrl }),
      tournamentAdminViewSchema,
    );
    if (result.isOk && this.requestedTournamentId === tournamentId) {
      this.viewState.set(result.value);
    }
    return result;
  }

  private async fetch(tournamentId: string): Promise<void> {
    this.requestedTournamentId = tournamentId;
    this.viewState.set(null);
    this.statusState.set('loading');
    this.failureState.set(null);
    const result = await resolveApiResult(
      this.http.get(buildAdminTournamentPath(tournamentId)),
      tournamentAdminViewSchema,
    );
    if (this.requestedTournamentId !== tournamentId) {
      return;
    }
    if (result.isOk) {
      this.viewState.set(result.value);
      this.statusState.set('ready');
      return;
    }
    this.failureState.set(result.failure);
    const isNotFound = isApiFailureWithCode(result.failure, API_ERROR_CODES.tournamentNotFound);
    this.statusState.set(isNotFound ? 'not-found' : 'error');
  }
}
