import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { API_ERROR_CODES, type LiveView } from '@tablo/contracts';
import type { ApiFailure } from '../api/api-failure';
import { describeGenericFailure, isApiFailureWithCode } from '../api/api-failure.helper';
import { RealtimeConnectionService } from '../realtime/realtime-connection.service';
import { LiveApiService } from './live-api.service';
import { describeNewCalls } from './live-announcement.helper';
import { computeServerClockOffset } from './live-recency.helper';

export type LiveStatus = 'loading' | 'ready' | 'not-found' | 'error';

export const LIVE_REFRESH_DEBOUNCE_MILLISECONDS = 150;

/** Suit l'instantané de l'écran live ; le flux public sert de signal pour le recharger. */
@Injectable()
export class LiveStore {
  private readonly api = inject(LiveApiService);
  private readonly viewState = signal<LiveView | null>(null);
  private readonly statusState = signal<LiveStatus>('loading');
  private readonly failureState = signal<ApiFailure | null>(null);
  private readonly serverClockOffsetState = signal(0);
  private readonly announcementState = signal('');

  private tournamentId: string | null = null;
  private refreshTimeoutHandle: ReturnType<typeof setTimeout> | null = null;
  private isFetching = false;
  private isRefetchQueued = false;

  readonly view = this.viewState.asReadonly();
  readonly status = this.statusState.asReadonly();
  readonly serverClockOffsetMilliseconds = this.serverClockOffsetState.asReadonly();
  readonly announcement = this.announcementState.asReadonly();
  readonly failureMessage = computed(() =>
    describeGenericFailure(this.failureState() ?? { kind: 'unexpected' }),
  );

  constructor() {
    const realtimeConnection = inject(RealtimeConnectionService);
    realtimeConnection.events$.pipe(takeUntilDestroyed()).subscribe(() => this.requestRefresh());
    realtimeConnection.reconnected$
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.requestRefresh());
    inject(DestroyRef).onDestroy(() => this.clearRefreshTimeout());
  }

  /** Suit le tournoi ; sans effet s'il est déjà suivi. */
  async follow(tournamentId: string): Promise<void> {
    if (tournamentId === this.tournamentId) {
      return;
    }
    this.tournamentId = tournamentId;
    this.clearRefreshTimeout();
    this.viewState.set(null);
    this.announcementState.set('');
    this.statusState.set('loading');
    this.failureState.set(null);
    await this.refresh();
  }

  /** Relance le chargement après un échec. */
  retry(): Promise<void> {
    if (this.viewState() === null) {
      this.statusState.set('loading');
    }
    return this.refresh();
  }

  private async refresh(): Promise<void> {
    if (this.tournamentId === null) {
      return;
    }
    if (this.isFetching) {
      this.isRefetchQueued = true;
      return;
    }
    this.isFetching = true;
    do {
      this.isRefetchQueued = false;
      await this.fetchSnapshot(this.tournamentId);
    } while (this.isRefetchQueued && this.tournamentId !== null);
    this.isFetching = false;
  }

  private requestRefresh(): void {
    if (this.tournamentId === null || this.refreshTimeoutHandle !== null) {
      return;
    }
    this.refreshTimeoutHandle = setTimeout(() => {
      this.refreshTimeoutHandle = null;
      void this.refresh();
    }, LIVE_REFRESH_DEBOUNCE_MILLISECONDS);
  }

  private clearRefreshTimeout(): void {
    if (this.refreshTimeoutHandle !== null) {
      clearTimeout(this.refreshTimeoutHandle);
      this.refreshTimeoutHandle = null;
    }
  }

  private async fetchSnapshot(tournamentId: string): Promise<void> {
    const result = await this.api.loadLiveView(tournamentId);
    if (this.tournamentId !== tournamentId) {
      return;
    }
    if (result.isOk) {
      this.applyView(result.value);
      return;
    }
    if (isApiFailureWithCode(result.failure, API_ERROR_CODES.tournamentNotFound)) {
      this.statusState.set('not-found');
    } else if (this.viewState() === null) {
      this.failureState.set(result.failure);
      this.statusState.set('error');
    }
  }

  private applyView(view: LiveView): void {
    this.serverClockOffsetState.set(computeServerClockOffset(view.generatedAt, Date.now()));
    this.announcementState.set(describeNewCalls(this.viewState(), view));
    this.viewState.set(view);
    this.statusState.set('ready');
  }
}
