import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import type {
  BracketTreeNode,
  KnockoutTreeNameResponse,
  PoolRankingResponse,
} from '@tablo/contracts';
import type { ApiResult } from '../../../core/api/api-failure';
import { FinalPhaseApiService } from '../../../core/final-phase/final-phase-api.service';
import {
  describeFinalPhaseBlocker,
  describeFinalPhaseFailure,
  formatSetDifference,
  formatWinLoss,
  mergeTieOrder,
} from '../../../core/final-phase/final-phase-labels.helper';
import { FinalPhaseStore } from '../../../core/final-phase/final-phase.store';
import { RoomStore } from '../../../core/room/room.store';
import { Alert } from '../../../ui/alert/alert';
import { BracketTreeView } from '../../../ui/bracket-tree/bracket-tree';
import { ConfirmDialog } from '../../../ui/confirm-dialog/confirm-dialog';
import { Icon } from '../../../ui/icon/icon';
import { PlayIcon, RotateCcwIcon } from '../../../ui/icon/icons';
import { LoadFailure } from '../../../ui/load-failure/load-failure';
import { type TiePlayer, TieOrderDialog } from './tie-order-dialog';

export interface TreeNodeSelection {
  readonly tree: KnockoutTreeNameResponse;
  readonly node: BracketTreeNode;
}

interface TieTarget {
  readonly pool: PoolRankingResponse;
  readonly players: readonly TiePlayer[];
}

/** Phase finale d'un tableau : classements de poules, génération, égalités et arbres. */
@Component({
  selector: 'app-final-phase-panel',
  imports: [Alert, BracketTreeView, ConfirmDialog, Icon, LoadFailure, TieOrderDialog],
  providers: [FinalPhaseApiService, FinalPhaseStore],
  templateUrl: './final-phase-panel.html',
  styleUrl: './final-phase-panel.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FinalPhasePanel {
  readonly tournamentId = input.required<string>();
  readonly bracketId = input.required<string>();
  readonly hasPools = input.required<boolean>();
  readonly nodeSelected = output<TreeNodeSelection>();

  protected readonly store = inject(FinalPhaseStore);
  protected readonly icons = { play: PlayIcon, reset: RotateCcwIcon };
  protected readonly isBusy = signal(false);
  protected readonly isCancelDialogOpen = signal(false);
  protected readonly tieTarget = signal<TieTarget | null>(null);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly dialogErrorMessage = signal<string | null>(null);
  protected readonly successMessage = signal<string | null>(null);
  protected readonly blockerLabels = computed(() =>
    (this.store.phase()?.blockers ?? []).map(describeFinalPhaseBlocker),
  );
  protected readonly formatSetDifference = formatSetDifference;
  protected readonly formatWinLoss = formatWinLoss;

  private readonly roomStore = inject(RoomStore);
  private lastSeenRoomRevision = this.roomStore.revision();

  constructor() {
    effect(() => void this.store.load(this.tournamentId(), this.bracketId()));
    effect(() => {
      const revision = this.roomStore.revision();
      if (revision > this.lastSeenRoomRevision) {
        void this.store.refresh();
      }
      this.lastSeenRoomRevision = revision;
    });
  }

  protected openTieDialog(pool: PoolRankingResponse, group: readonly string[]): void {
    const players = group.map((playerId) => ({
      id: playerId,
      name: pool.standings.find((standing) => standing.playerId === playerId)?.displayName ?? '',
    }));
    this.dialogErrorMessage.set(null);
    this.tieTarget.set({ pool, players });
  }

  protected closeTieDialog(): void {
    this.tieTarget.set(null);
  }

  protected async saveTieOrder(orderedPlayerIds: readonly string[]): Promise<void> {
    const target = this.tieTarget();
    if (target === null) {
      return;
    }
    const tieOrder = mergeTieOrder(target.pool.tieOrder, orderedPlayerIds);
    const result = await this.run(
      () => this.store.setTieOrder(target.pool.poolId, tieOrder),
      this.dialogErrorMessage,
    );
    if (result?.isOk) {
      this.tieTarget.set(null);
      this.successMessage.set('Égalité tranchée.');
    }
  }

  protected async generate(): Promise<void> {
    const result = await this.run(() => this.store.generate(), this.errorMessage);
    if (result?.isOk) {
      this.successMessage.set('Tableau final généré.');
    }
  }

  protected openCancelDialog(): void {
    this.dialogErrorMessage.set(null);
    this.isCancelDialogOpen.set(true);
  }

  protected closeCancelDialog(): void {
    this.isCancelDialogOpen.set(false);
  }

  protected async cancelFinalPhase(): Promise<void> {
    const result = await this.run(() => this.store.reset(), this.dialogErrorMessage);
    if (result?.isOk) {
      this.isCancelDialogOpen.set(false);
      this.successMessage.set('Tableau final annulé.');
    }
  }

  private async run(
    action: () => Promise<ApiResult<unknown>>,
    messageTarget: { set(value: string | null): void },
  ): Promise<ApiResult<unknown> | null> {
    if (this.isBusy()) {
      return null;
    }
    this.isBusy.set(true);
    messageTarget.set(null);
    this.errorMessage.set(null);
    this.successMessage.set(null);
    const result = await action();
    this.isBusy.set(false);
    if (!result.isOk) {
      messageTarget.set(describeFinalPhaseFailure(result.failure));
    }
    return result;
  }
}
