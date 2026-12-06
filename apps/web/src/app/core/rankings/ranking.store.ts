import { Injectable, computed, inject, signal } from '@angular/core';
import type { BracketRanking } from '@tablo/contracts';
import type { ApiFailure } from '../api/api-failure';
import { describeGenericFailure } from '../api/api-failure.helper';
import { RankingApiService } from './ranking-api.service';

export type RankingStatus = 'idle' | 'loading' | 'ready' | 'error';

interface RankingScope {
  readonly tournamentId: string;
  readonly bracketId: string | null;
}

/** Charge le classement d'un tableau, ou ceux de tout le tournoi ; se rafraîchit sans vider l'écran. */
@Injectable()
export class RankingStore {
  private readonly api = inject(RankingApiService);
  private readonly rankingsState = signal<readonly BracketRanking[]>([]);
  private readonly statusState = signal<RankingStatus>('idle');
  private readonly failureState = signal<ApiFailure | null>(null);
  private scope: RankingScope | null = null;

  readonly rankings = this.rankingsState.asReadonly();
  readonly status = this.statusState.asReadonly();
  readonly failureMessage = computed(() =>
    describeGenericFailure(this.failureState() ?? { kind: 'unexpected' }),
  );

  /** Charge le classement d'un tableau, ou de tous les tableaux si `bracketId` est `null`. */
  async load(tournamentId: string, bracketId: string | null): Promise<void> {
    const isSameScope =
      this.scope?.tournamentId === tournamentId && this.scope.bracketId === bracketId;
    if (isSameScope && this.statusState() !== 'error') {
      return;
    }
    this.scope = { tournamentId, bracketId };
    this.rankingsState.set([]);
    this.statusState.set('loading');
    this.failureState.set(null);
    await this.fetch(this.scope, true);
  }

  async retry(): Promise<void> {
    if (this.scope !== null) {
      this.statusState.set('loading');
      await this.fetch(this.scope, true);
    }
  }

  async refresh(): Promise<void> {
    if (this.scope !== null && this.statusState() === 'ready') {
      await this.fetch(this.scope, false);
    }
  }

  private async fetch(scope: RankingScope, isInitial: boolean): Promise<void> {
    const result =
      scope.bracketId === null
        ? await this.api.getRankings(scope.tournamentId)
        : await this.api.getBracketRanking(scope.tournamentId, scope.bracketId);
    if (this.scope !== scope) {
      return;
    }
    if (result.isOk) {
      this.rankingsState.set('brackets' in result.value ? result.value.brackets : [result.value]);
      this.statusState.set('ready');
    } else if (isInitial) {
      this.failureState.set(result.failure);
      this.statusState.set('error');
    }
  }
}
