import { Injectable, computed, inject, signal } from '@angular/core';
import type { FinalPhase } from '@tablo/contracts';
import type { ApiFailure, ApiResult } from '../api/api-failure';
import { describeGenericFailure } from '../api/api-failure.helper';
import { FinalPhaseApiService } from './final-phase-api.service';

export type FinalPhaseStatus = 'idle' | 'loading' | 'ready' | 'error';

interface RequestedBracket {
  readonly tournamentId: string;
  readonly bracketId: string;
}

const UNAVAILABLE_RESULT: ApiResult<never> = { isOk: false, failure: { kind: 'unexpected' } };

/** Charge la phase finale d'un tableau et applique les actions du juge-arbitre. */
@Injectable()
export class FinalPhaseStore {
  private readonly api = inject(FinalPhaseApiService);
  private readonly phaseState = signal<FinalPhase | null>(null);
  private readonly statusState = signal<FinalPhaseStatus>('idle');
  private readonly failureState = signal<ApiFailure | null>(null);
  private requestedBracket: RequestedBracket | null = null;

  readonly phase = this.phaseState.asReadonly();
  readonly status = this.statusState.asReadonly();
  readonly failureMessage = computed(() =>
    describeGenericFailure(this.failureState() ?? { kind: 'unexpected' }),
  );

  /** Charge la phase finale ; sans effet si elle est déjà chargée ou en cours de chargement. */
  async load(tournamentId: string, bracketId: string): Promise<void> {
    const isAlreadyRequested =
      this.requestedBracket?.tournamentId === tournamentId &&
      this.requestedBracket.bracketId === bracketId &&
      (this.statusState() === 'loading' || this.statusState() === 'ready');
    if (!isAlreadyRequested) {
      this.requestedBracket = { tournamentId, bracketId };
      await this.fetch(this.requestedBracket);
    }
  }

  async retry(): Promise<void> {
    if (this.requestedBracket !== null) {
      await this.fetch(this.requestedBracket);
    }
  }

  /** Recharge sans vider l'écran, pour suivre les matchs de l'arbre. */
  async refresh(): Promise<void> {
    const request = this.requestedBracket;
    if (request === null || this.statusState() !== 'ready') {
      return;
    }
    const result = await this.api.get(request.tournamentId, request.bracketId);
    if (result.isOk && this.requestedBracket === request) {
      this.phaseState.set(result.value);
    }
  }

  generate(): Promise<ApiResult<FinalPhase>> {
    return this.execute((request) => this.api.generate(request.tournamentId, request.bracketId));
  }

  reset(): Promise<ApiResult<FinalPhase>> {
    return this.execute((request) => this.api.reset(request.tournamentId, request.bracketId));
  }

  setTieOrder(poolId: string, playerIds: readonly string[]): Promise<ApiResult<FinalPhase>> {
    return this.execute((request) =>
      this.api.setTieOrder(request.tournamentId, request.bracketId, poolId, playerIds),
    );
  }

  private async execute(
    call: (request: RequestedBracket) => Promise<ApiResult<FinalPhase>>,
  ): Promise<ApiResult<FinalPhase>> {
    const request = this.requestedBracket;
    if (request === null) {
      return UNAVAILABLE_RESULT;
    }
    const result = await call(request);
    if (result.isOk && this.requestedBracket === request) {
      this.phaseState.set(result.value);
    }
    return result;
  }

  private async fetch(request: RequestedBracket): Promise<void> {
    this.phaseState.set(null);
    this.statusState.set('loading');
    this.failureState.set(null);
    const result = await this.api.get(request.tournamentId, request.bracketId);
    if (this.requestedBracket !== request) {
      return;
    }
    if (result.isOk) {
      this.phaseState.set(result.value);
      this.statusState.set('ready');
    } else {
      this.failureState.set(result.failure);
      this.statusState.set('error');
    }
  }
}
