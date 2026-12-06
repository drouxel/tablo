import { Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { API_ERROR_CODES, type PublicMatchView } from '@tablo/contracts';
import type { SetScore } from '@tablo/domain';
import type { ApiFailure, ApiResult } from '../api/api-failure';
import { describeGenericFailure, isApiFailureWithCode } from '../api/api-failure.helper';
import type { PublicRealtimeEvent } from '../realtime/public-realtime-event.helper';
import { RealtimeConnectionService } from '../realtime/realtime-connection.service';
import { PublicMatchApiService } from './public-match-api.service';
import { type SubmitScoreFailure, toSubmitScoreFailure } from './submit-score-failure.helper';

export type PublicMatchTarget =
  | { readonly kind: 'table'; readonly tournamentId: string; readonly tableNumber: number }
  | { readonly kind: 'match'; readonly tournamentId: string; readonly matchId: string };

export type PublicMatchStatus = 'loading' | 'ready' | 'not-found' | 'error';

const NOT_FOUND_CODES: readonly string[] = [
  API_ERROR_CODES.tableNotFound,
  API_ERROR_CODES.matchNotFound,
];

function isSameTarget(first: PublicMatchTarget | null, second: PublicMatchTarget): boolean {
  if (first?.tournamentId !== second.tournamentId) {
    return false;
  }
  if (first.kind === 'table' && second.kind === 'table') {
    return first.tableNumber === second.tableNumber;
  }
  return first.kind === 'match' && second.kind === 'match' && first.matchId === second.matchId;
}

/** Suit le match d'une table ou un match précis, le tient à jour en temps réel et envoie son score. */
@Injectable()
export class PublicMatchStore {
  private readonly api = inject(PublicMatchApiService);
  private readonly matchState = signal<PublicMatchView | null>(null);
  private readonly statusState = signal<PublicMatchStatus>('loading');
  private readonly failureState = signal<ApiFailure | null>(null);
  private readonly isSubmittingState = signal(false);
  private readonly submitFailureState = signal<SubmitScoreFailure | null>(null);
  private target: PublicMatchTarget | null = null;
  private latestRequestNumber = 0;

  readonly match = this.matchState.asReadonly();
  readonly status = this.statusState.asReadonly();
  readonly isSubmitting = this.isSubmittingState.asReadonly();
  readonly submitFailure = this.submitFailureState.asReadonly();
  readonly failureMessage = computed(() =>
    describeGenericFailure(this.failureState() ?? { kind: 'unexpected' }),
  );

  constructor() {
    const realtimeConnection = inject(RealtimeConnectionService);
    realtimeConnection.events$
      .pipe(takeUntilDestroyed())
      .subscribe((event) => this.handleRealtimeEvent(event));
    realtimeConnection.reconnected$.pipe(takeUntilDestroyed()).subscribe(() => void this.refresh());
  }

  /** Suit la cible ; sans effet si elle est déjà suivie. */
  async follow(target: PublicMatchTarget): Promise<void> {
    if (isSameTarget(this.target, target)) {
      return;
    }
    this.target = target;
    this.matchState.set(null);
    this.submitFailureState.set(null);
    await this.fetch(false);
  }

  /** Relance le chargement après un échec. */
  retry(): Promise<void> {
    return this.fetch(false);
  }

  /** Recharge l'état courant sans repasser par l'écran de chargement. */
  refresh(): Promise<void> {
    return this.fetch(true);
  }

  /** Envoie les manches saisies ; retourne vrai quand le serveur a accepté le score. */
  async submitScore(sets: readonly SetScore[]): Promise<boolean> {
    const match = this.matchState();
    if (this.target === null || match === null || this.isSubmittingState()) {
      return false;
    }
    this.isSubmittingState.set(true);
    this.submitFailureState.set(null);
    const result = await this.api.submitScore(this.target.tournamentId, match.matchId, sets);
    this.isSubmittingState.set(false);
    if (result.isOk) {
      this.latestRequestNumber += 1;
      this.applyMatch(result.value);
      return true;
    }
    await this.handleSubmitFailure(toSubmitScoreFailure(result.failure));
    return false;
  }

  private async handleSubmitFailure(failure: SubmitScoreFailure): Promise<void> {
    if (failure.kind === 'state-changed' || failure.kind === 'not-found') {
      await this.refresh();
    }
    this.submitFailureState.set(failure);
  }

  private applyMatch(match: PublicMatchView | null): void {
    const previousMatch = this.matchState();
    if (previousMatch?.matchId !== match?.matchId || previousMatch?.status !== match?.status) {
      this.submitFailureState.set(null);
    }
    this.matchState.set(match);
  }

  private handleRealtimeEvent(event: PublicRealtimeEvent): void {
    const target = this.target;
    if (target === null || event.type === 'bracket-changed') {
      return;
    }
    const shownMatchId = this.matchState()?.matchId;
    const isRelevant =
      event.type === 'match-changed'
        ? event.matchId === (target.kind === 'match' ? target.matchId : shownMatchId)
        : target.kind === 'table' && event.tableNumber === target.tableNumber;
    if (isRelevant) {
      void this.refresh();
    }
  }

  private async fetch(isSilent: boolean): Promise<void> {
    const target = this.target;
    if (target === null) {
      return;
    }
    this.latestRequestNumber += 1;
    const requestNumber = this.latestRequestNumber;
    const isKeepingState = isSilent && this.statusState() === 'ready';
    if (!isKeepingState) {
      this.statusState.set('loading');
      this.failureState.set(null);
    }
    const result = await this.load(target);
    if (requestNumber === this.latestRequestNumber) {
      this.applyLoadResult(result, isKeepingState);
    }
  }

  private load(target: PublicMatchTarget): Promise<ApiResult<PublicMatchView | null>> {
    return target.kind === 'table'
      ? this.api.loadActiveTableMatch(target.tournamentId, target.tableNumber)
      : this.api.loadMatch(target.tournamentId, target.matchId);
  }

  private applyLoadResult(
    result: ApiResult<PublicMatchView | null>,
    isKeepingState: boolean,
  ): void {
    if (result.isOk) {
      this.applyMatch(result.value);
      this.statusState.set('ready');
      return;
    }
    const isNotFound = NOT_FOUND_CODES.some((code) => isApiFailureWithCode(result.failure, code));
    if (isNotFound) {
      this.applyMatch(null);
      this.statusState.set('not-found');
    } else if (!isKeepingState) {
      this.failureState.set(result.failure);
      this.statusState.set('error');
    }
  }
}
