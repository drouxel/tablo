import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  ROOM_CHANGED_EVENT_TYPE,
  SCORE_SUBMITTED_EVENT_TYPE,
  type RoomMatch,
  type RoomView,
  type SetScoreResponse,
} from '@tablo/contracts';
import type { ApiFailure, ApiResult } from '../api/api-failure';
import { describeGenericFailure } from '../api/api-failure.helper';
import { AdminEventStreamService } from '../realtime/admin-event-stream.service';
import { RoomApiService } from './room-api.service';
import { describeRoomFailure, isStaleRoomState } from './room-failure.helper';
import { listFreeTableNumbers } from './call-queue.helper';
import {
  buildPlayerNameIndex,
  countOccupiedTables,
  findNewPendingMatchIds,
  findRoomMatch,
} from './room-snapshot.helper';

export type RoomStatus = 'idle' | 'loading' | 'ready' | 'error';

export type RoomCommandResult = ApiResult<RoomMatch>;

export const ROOM_REFRESH_DEBOUNCE_MILLISECONDS = 150;

const UNAVAILABLE_RESULT: RoomCommandResult = { isOk: false, failure: { kind: 'unexpected' } };
const EMPTY_ID_SET: ReadonlySet<string> = new Set();

/** État de la salle : tables, file d'appel, scores à valider ; se recharge dès que le flux signale un changement. */
@Injectable()
export class RoomStore {
  private readonly api = inject(RoomApiService);
  private readonly stream = inject(AdminEventStreamService);
  private readonly roomState = signal<RoomView | null>(null);
  private readonly statusState = signal<RoomStatus>('idle');
  private readonly failureState = signal<ApiFailure | null>(null);
  private readonly newPendingMatchIdsState = signal<ReadonlySet<string>>(EMPTY_ID_SET);
  private readonly lastLoadedAtState = signal<Date | null>(null);
  private readonly revisionState = signal(0);
  private readonly runningCommandCountState = signal(0);

  private tournamentId: string | null = null;
  private refreshTimeoutHandle: ReturnType<typeof setTimeout> | null = null;
  private isFetching = false;
  private isRefetchQueued = false;

  readonly room = this.roomState.asReadonly();
  readonly status = this.statusState.asReadonly();
  readonly lastLoadedAt = this.lastLoadedAtState.asReadonly();
  readonly newPendingMatchIds = this.newPendingMatchIdsState.asReadonly();

  /** Augmente à chaque instantané appliqué ; permet aux pages de réagir à un changement. */
  readonly revision = this.revisionState.asReadonly();
  readonly failureMessage = computed(() =>
    describeGenericFailure(this.failureState() ?? { kind: 'unexpected' }),
  );
  readonly isBusy = computed(() => this.runningCommandCountState() > 0);
  readonly tables = computed(() => this.roomState()?.tables ?? []);
  readonly queue = computed(() => this.roomState()?.queue ?? []);
  readonly pendingValidation = computed(() => this.roomState()?.pendingValidation ?? []);
  readonly recentResults = computed(() => this.roomState()?.recentResults ?? []);
  readonly playedMatchCount = computed(() => this.roomState()?.playedMatchCount ?? 0);
  readonly totalMatchCount = computed(() => this.roomState()?.totalMatchCount ?? 0);
  readonly occupiedTableCount = computed(() => countOccupiedTables(this.tables()));
  readonly freeTableNumbers = computed(() => listFreeTableNumbers(this.tables()));
  readonly playerNames = computed(() => {
    const room = this.roomState();
    return room === null ? new Map<string, string>() : buildPlayerNameIndex(room);
  });

  constructor() {
    this.stream.events$.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (event.type === ROOM_CHANGED_EVENT_TYPE || event.type === SCORE_SUBMITTED_EVENT_TYPE) {
        this.requestRefresh();
      }
    });
    this.stream.reconnected$.pipe(takeUntilDestroyed()).subscribe(() => this.requestRefresh());
    inject(DestroyRef).onDestroy(() => this.clearRefreshTimeout());
  }

  /** Charge la salle du tournoi ; sans effet si elle est déjà suivie. */
  async connect(tournamentId: string): Promise<void> {
    if (tournamentId === this.tournamentId) {
      return;
    }
    this.tournamentId = tournamentId;
    this.roomState.set(null);
    this.newPendingMatchIdsState.set(EMPTY_ID_SET);
    this.lastLoadedAtState.set(null);
    this.statusState.set('loading');
    this.failureState.set(null);
    await this.refresh();
  }

  /** Recharge l'instantané de la salle ; les demandes simultanées sont regroupées. */
  async refresh(): Promise<void> {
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
    } while (this.isRefetchQueued);
    this.isFetching = false;
  }

  /** Relance le chargement après un échec. */
  retry(): Promise<void> {
    if (this.roomState() === null) {
      this.statusState.set('loading');
    }
    return this.refresh();
  }

  findMatch(matchId: string): RoomMatch | null {
    const room = this.roomState();
    return room === null ? null : findRoomMatch(room, matchId);
  }

  assign(matchId: string, tableNumber: number): Promise<RoomCommandResult> {
    return this.run((tournamentId) => this.api.assign(tournamentId, matchId, tableNumber));
  }

  unassign(matchId: string): Promise<RoomCommandResult> {
    return this.run((tournamentId) => this.api.unassign(tournamentId, matchId));
  }

  move(matchId: string, tableNumber: number): Promise<RoomCommandResult> {
    return this.run((tournamentId) => this.api.move(tournamentId, matchId, tableNumber));
  }

  rejectScore(matchId: string): Promise<RoomCommandResult> {
    return this.run((tournamentId) => this.api.rejectScore(tournamentId, matchId));
  }

  /** Valide le score soumis, ou le remplace par `sets` ; `sets` est requis pour un match en cours. */
  validate(matchId: string, sets: readonly SetScoreResponse[] | null): Promise<RoomCommandResult> {
    return this.run((tournamentId) => this.api.validate(tournamentId, matchId, sets));
  }

  /** Corrige un match terminé ; `hasConfirmedInvalidation` accepte l'effacement des résultats aval. */
  correct(
    matchId: string,
    sets: readonly SetScoreResponse[],
    hasConfirmedInvalidation = false,
  ): Promise<RoomCommandResult> {
    return this.run((tournamentId) =>
      this.api.correct(tournamentId, matchId, sets, hasConfirmedInvalidation),
    );
  }

  forfeit(matchId: string, forfeitedPlayerId: string): Promise<RoomCommandResult> {
    return this.run((tournamentId) => this.api.forfeit(tournamentId, matchId, forfeitedPlayerId));
  }

  /** Décrit en français l'échec d'une action, en nommant les joueurs concernés. */
  describeFailure(failure: ApiFailure): string {
    return describeRoomFailure(failure, this.playerNames());
  }

  private async run(
    call: (tournamentId: string) => Promise<RoomCommandResult>,
  ): Promise<RoomCommandResult> {
    if (this.tournamentId === null) {
      return UNAVAILABLE_RESULT;
    }
    this.runningCommandCountState.update((count) => count + 1);
    const result = await call(this.tournamentId);
    this.runningCommandCountState.update((count) => count - 1);
    if (result.isOk || isStaleRoomState(result.failure)) {
      await this.refresh();
    }
    return result;
  }

  private requestRefresh(): void {
    if (this.refreshTimeoutHandle !== null) {
      return;
    }
    this.refreshTimeoutHandle = setTimeout(() => {
      this.refreshTimeoutHandle = null;
      void this.refresh();
    }, ROOM_REFRESH_DEBOUNCE_MILLISECONDS);
  }

  private clearRefreshTimeout(): void {
    if (this.refreshTimeoutHandle !== null) {
      clearTimeout(this.refreshTimeoutHandle);
      this.refreshTimeoutHandle = null;
    }
  }

  private async fetchSnapshot(tournamentId: string): Promise<void> {
    const result = await this.api.getRoom(tournamentId);
    if (this.tournamentId !== tournamentId) {
      return;
    }
    if (result.isOk) {
      this.newPendingMatchIdsState.set(findNewPendingMatchIds(this.roomState(), result.value));
      this.roomState.set(result.value);
      this.lastLoadedAtState.set(new Date());
      this.revisionState.update((revision) => revision + 1);
      this.statusState.set('ready');
    } else if (this.roomState() === null) {
      this.failureState.set(result.failure);
      this.statusState.set('error');
    }
  }
}
