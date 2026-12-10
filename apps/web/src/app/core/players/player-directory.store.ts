import { Injectable, computed, inject, signal } from '@angular/core';
import type {
  ChangePlayerStatusResponse,
  CreatePlayerRequest,
  ImportPlayersResponse,
  Player,
  UpdatePlayerRequest,
} from '@tablo/contracts';
import type { PlayerImportRow } from '@tablo/domain';
import type { ApiFailure, ApiResult } from '../api/api-failure';
import { describeGenericFailure } from '../api/api-failure.helper';
import { type PlayerGlobalStatus, sortPlayersByName } from './player-display.helper';
import { PlayerApiService } from './player-api.service';

export type PlayerDirectoryStatus = 'idle' | 'loading' | 'ready' | 'error';

const UNAVAILABLE_RESULT: ApiResult<never> = { isOk: false, failure: { kind: 'unexpected' } };

/** Conserve la liste des joueurs du tournoi, partagée par le menu, la page Joueurs et les tableaux. */
@Injectable()
export class PlayerDirectoryStore {
  private readonly api = inject(PlayerApiService);
  private readonly playersState = signal<readonly Player[]>([]);
  private readonly statusState = signal<PlayerDirectoryStatus>('idle');
  private readonly failureState = signal<ApiFailure | null>(null);
  private requestedTournamentId: string | null = null;

  readonly status = this.statusState.asReadonly();
  readonly players = computed(() => sortPlayersByName(this.playersState()));
  readonly playerCount = computed(() => this.playersState().length);
  readonly playersById = computed(
    () => new Map(this.playersState().map((player) => [player.id, player])),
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
      this.playersState.set([]);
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

  create(request: CreatePlayerRequest): Promise<ApiResult<Player>> {
    return this.execute(
      (tournamentId) => this.api.create(tournamentId, request),
      (player) => this.playersState.update((players) => [...players, player]),
    );
  }

  update(playerId: string, request: UpdatePlayerRequest): Promise<ApiResult<Player>> {
    return this.execute(
      (tournamentId) => this.api.update(tournamentId, playerId, request),
      (player) => this.replacePlayer(player),
    );
  }

  remove(playerId: string): Promise<ApiResult<null>> {
    return this.execute(
      (tournamentId) => this.api.remove(tournamentId, playerId),
      () => this.playersState.update((players) => players.filter(({ id }) => id !== playerId)),
    );
  }

  changeStatus(
    playerId: string,
    globalStatus: PlayerGlobalStatus,
  ): Promise<ApiResult<ChangePlayerStatusResponse>> {
    return this.execute(
      (tournamentId) => this.api.changeStatus(tournamentId, playerId, { globalStatus }),
      (response) => this.replacePlayer(response.player),
    );
  }

  register(playerId: string, bracketId: string, shouldForce: boolean): Promise<ApiResult<Player>> {
    return this.execute(
      (tournamentId) =>
        this.api.register(
          tournamentId,
          playerId,
          shouldForce ? { bracketId, shouldForce } : { bracketId },
        ),
      (player) => this.replacePlayer(player),
    );
  }

  unregister(playerId: string, bracketId: string): Promise<ApiResult<Player>> {
    return this.execute(
      (tournamentId) => this.api.unregister(tournamentId, playerId, bracketId),
      (player) => this.replacePlayer(player),
    );
  }

  /** Envoie les lignes structurées ; après un import réussi, la liste est rechargée avec les joueurs créés. */
  async importRows(
    rows: readonly PlayerImportRow[],
    shouldForcePolicyConflicts: boolean,
  ): Promise<ApiResult<ImportPlayersResponse>> {
    const importedRows = rows.map((row) => ({
      lineNumber: row.lineNumber,
      lastName: row.lastName,
      firstName: row.firstName,
      rating: row.rating,
      bracketNames: [...row.bracketNames],
    }));
    const result = await this.execute(
      (tournamentId) =>
        this.api.importRows(
          tournamentId,
          shouldForcePolicyConflicts
            ? { rows: importedRows, shouldForcePolicyConflicts }
            : { rows: importedRows },
        ),
      () => undefined,
    );
    if (result.isOk) {
      await this.refresh();
    }
    return result;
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

  private replacePlayer(updatedPlayer: Player): void {
    this.playersState.update((players) =>
      players.map((player) => (player.id === updatedPlayer.id ? updatedPlayer : player)),
    );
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
      this.playersState.set(result.value.players);
      this.statusState.set('ready');
    } else if (statusWhileLoading === 'loading') {
      this.failureState.set(result.failure);
      this.statusState.set('error');
    }
  }
}
