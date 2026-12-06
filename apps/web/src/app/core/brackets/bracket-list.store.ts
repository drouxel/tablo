import { Injectable, computed, inject, signal } from '@angular/core';
import type { Bracket, BracketConfigurationRequest } from '@tablo/contracts';
import type { ApiFailure, ApiResult } from '../api/api-failure';
import { describeGenericFailure } from '../api/api-failure.helper';
import { BracketApiService } from './bracket-api.service';

export type BracketListStatus = 'idle' | 'loading' | 'ready' | 'error';

const UNAVAILABLE_RESULT: ApiResult<never> = { isOk: false, failure: { kind: 'unexpected' } };

/** Conserve la liste des tableaux du tournoi, partagée par les pages Joueurs et Tableaux. */
@Injectable()
export class BracketListStore {
  private readonly api = inject(BracketApiService);
  private readonly bracketsState = signal<readonly Bracket[]>([]);
  private readonly statusState = signal<BracketListStatus>('idle');
  private readonly failureState = signal<ApiFailure | null>(null);
  private requestedTournamentId: string | null = null;

  readonly brackets = this.bracketsState.asReadonly();
  readonly status = this.statusState.asReadonly();
  readonly bracketsById = computed(
    () => new Map(this.bracketsState().map((bracket) => [bracket.id, bracket])),
  );
  readonly bracketNamesById = computed(
    () => new Map(this.bracketsState().map((bracket) => [bracket.id, bracket.name])),
  );
  readonly failureMessage = computed(() =>
    describeGenericFailure(this.failureState() ?? { kind: 'unexpected' }),
  );

  /** Charge la liste ; sans effet si elle est déjà chargée ou en cours de chargement. */
  async load(tournamentId: string): Promise<void> {
    const isAlreadyRequested =
      this.requestedTournamentId === tournamentId &&
      (this.statusState() === 'loading' || this.statusState() === 'ready');
    if (!isAlreadyRequested) {
      this.requestedTournamentId = tournamentId;
      this.bracketsState.set([]);
      await this.fetch(tournamentId, 'loading');
    }
  }

  /** Relance le chargement après un échec. */
  async retry(): Promise<void> {
    if (this.requestedTournamentId !== null) {
      await this.fetch(this.requestedTournamentId, 'loading');
    }
  }

  /** Recharge la liste sans l'effacer ; la liste affichée reste en place si le rechargement échoue. */
  async refresh(): Promise<void> {
    if (this.requestedTournamentId !== null) {
      await this.fetch(this.requestedTournamentId, 'ready');
    }
  }

  create(request: BracketConfigurationRequest): Promise<ApiResult<Bracket>> {
    return this.execute(
      (tournamentId) => this.api.create(tournamentId, request),
      (bracket) => this.bracketsState.update((brackets) => [...brackets, bracket]),
    );
  }

  update(bracketId: string, request: BracketConfigurationRequest): Promise<ApiResult<Bracket>> {
    return this.execute(
      (tournamentId) => this.api.update(tournamentId, bracketId, request),
      (bracket) => this.replace(bracket),
    );
  }

  remove(bracketId: string): Promise<ApiResult<null>> {
    return this.execute(
      (tournamentId) => this.api.remove(tournamentId, bracketId),
      () => this.bracketsState.update((brackets) => brackets.filter(({ id }) => id !== bracketId)),
    );
  }

  /** Remplace un tableau par sa version à jour, par exemple après sa validation. */
  replace(updatedBracket: Bracket): void {
    this.bracketsState.update((brackets) =>
      brackets.map((bracket) => (bracket.id === updatedBracket.id ? updatedBracket : bracket)),
    );
  }

  private async execute<TValue>(
    request: (tournamentId: string) => Promise<ApiResult<TValue>>,
    applyValue: (value: TValue) => void,
  ): Promise<ApiResult<TValue>> {
    const tournamentId = this.requestedTournamentId;
    if (tournamentId === null) {
      return UNAVAILABLE_RESULT;
    }
    const result = await request(tournamentId);
    if (result.isOk && this.requestedTournamentId === tournamentId) {
      applyValue(result.value);
    }
    return result;
  }

  private async fetch(
    tournamentId: string,
    statusWhileLoading: 'loading' | 'ready',
  ): Promise<void> {
    if (statusWhileLoading === 'loading') {
      this.statusState.set('loading');
      this.failureState.set(null);
    }
    const result = await this.api.list(tournamentId);
    if (this.requestedTournamentId !== tournamentId) {
      return;
    }
    if (result.isOk) {
      this.bracketsState.set(result.value.brackets);
      this.statusState.set('ready');
    } else if (statusWhileLoading === 'loading') {
      this.failureState.set(result.failure);
      this.statusState.set('error');
    }
  }
}
