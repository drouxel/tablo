import { Injectable, computed, inject, signal } from '@angular/core';
import { API_ERROR_CODES, type BracketDetail } from '@tablo/contracts';
import type { ApiFailure, ApiResult } from '../api/api-failure';
import { describeGenericFailure, isApiFailureWithCode } from '../api/api-failure.helper';
import { BracketApiService } from './bracket-api.service';
import { BracketListStore } from './bracket-list.store';

export type BracketDetailStatus = 'idle' | 'loading' | 'ready' | 'not-found' | 'error';

interface RequestedBracket {
  readonly tournamentId: string;
  readonly bracketId: string;
}

const UNAVAILABLE_RESULT: ApiResult<never> = { isOk: false, failure: { kind: 'unexpected' } };

/** Charge un tableau avec ses poules et ses matchs, et applique les actions du juge-arbitre. */
@Injectable()
export class BracketDetailStore {
  private readonly api = inject(BracketApiService);
  private readonly bracketList = inject(BracketListStore);
  private readonly detailState = signal<BracketDetail | null>(null);
  private readonly statusState = signal<BracketDetailStatus>('idle');
  private readonly failureState = signal<ApiFailure | null>(null);
  private requestedBracket: RequestedBracket | null = null;

  readonly detail = this.detailState.asReadonly();
  readonly status = this.statusState.asReadonly();
  readonly failureMessage = computed(() =>
    describeGenericFailure(this.failureState() ?? { kind: 'unexpected' }),
  );

  /** Charge le tableau ; sans effet s'il est déjà chargé ou en cours de chargement. */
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

  /** Relance le chargement après un échec. */
  async retry(): Promise<void> {
    if (this.requestedBracket !== null) {
      await this.fetch(this.requestedBracket);
    }
  }

  /** Recharge le tableau sans vider l'écran, pour suivre les matchs en cours. */
  async refresh(): Promise<void> {
    const request = this.requestedBracket;
    if (request === null || this.statusState() !== 'ready') {
      return;
    }
    const result = await this.api.get(request.tournamentId, request.bracketId);
    if (result.isOk && this.requestedBracket === request) {
      this.detailState.set(result.value);
    }
  }

  generatePools(): Promise<ApiResult<BracketDetail>> {
    return this.execute((request) =>
      this.api.generatePools(request.tournamentId, request.bracketId),
    );
  }

  movePlayer(playerId: string, targetPoolId: string): Promise<ApiResult<BracketDetail>> {
    return this.execute((request) =>
      this.api.movePlayer(request.tournamentId, request.bracketId, { playerId, targetPoolId }),
    );
  }

  start(): Promise<ApiResult<BracketDetail>> {
    return this.execute((request) => this.api.start(request.tournamentId, request.bracketId));
  }

  private async execute(
    call: (request: RequestedBracket) => Promise<ApiResult<BracketDetail>>,
  ): Promise<ApiResult<BracketDetail>> {
    const request = this.requestedBracket;
    if (request === null) {
      return UNAVAILABLE_RESULT;
    }
    const result = await call(request);
    if (result.isOk && this.requestedBracket === request) {
      this.detailState.set(result.value);
      this.bracketList.replace(result.value.bracket);
    }
    return result;
  }

  private async fetch(request: RequestedBracket): Promise<void> {
    this.detailState.set(null);
    this.statusState.set('loading');
    this.failureState.set(null);
    const result = await this.api.get(request.tournamentId, request.bracketId);
    if (this.requestedBracket !== request) {
      return;
    }
    if (result.isOk) {
      this.detailState.set(result.value);
      this.statusState.set('ready');
      return;
    }
    this.failureState.set(result.failure);
    const isNotFound = isApiFailureWithCode(result.failure, API_ERROR_CODES.bracketNotFound);
    this.statusState.set(isNotFound ? 'not-found' : 'error');
  }
}
