import {
  type CdkDragDrop,
  CdkDrag,
  CdkDragHandle,
  CdkDropList,
  CdkDropListGroup,
} from '@angular/cdk/drag-drop';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { PoolMoveTarget } from './pool-view.helper';
import { API_ERROR_CODES, type SetScoreResponse } from '@tablo/contracts';
import type { ApiFailure, ApiResult } from '../../../core/api/api-failure';
import { BracketDetailStore } from '../../../core/brackets/bracket-detail.store';
import { BracketListStore } from '../../../core/brackets/bracket-list.store';
import {
  BRACKET_STATUS_PRESENTATIONS,
  describeBracketFailure,
  describeBracketFormat,
  describeBracketRules,
  describePoolPhase,
  hasPools,
} from '../../../core/brackets/bracket-labels.helper';
import { formatCountLabel } from '../../../core/format/count-label.helper';
import { readInputValue } from '../../../core/forms/focus-first-invalid-field.helper';
import { PlayerDirectoryStore } from '../../../core/players/player-directory.store';
import {
  type CorrectionCascade,
  extractCorrectionCascade,
} from '../../../core/room/correction-cascade.helper';
import { RoomStore } from '../../../core/room/room.store';
import { Alert } from '../../../ui/alert/alert';
import { BracketRankingPanel } from './bracket-ranking-panel';
import { FinalPhasePanel, type TreeNodeSelection } from './final-phase-panel';
import { buildTreeCorrectionTarget } from './tree-correction.helper';
import { ConfirmDialog } from '../../../ui/confirm-dialog/confirm-dialog';
import { Icon } from '../../../ui/icon/icon';
import {
  GripVerticalIcon,
  PencilIcon,
  PlayIcon,
  ShuffleIcon,
  TrashIcon,
} from '../../../ui/icon/icons';
import { LoadFailure } from '../../../ui/load-failure/load-failure';
import { PageHeader } from '../../../ui/page-header/page-header';
import { ScoreCorrectionDialog } from '../../../ui/score-correction-dialog/score-correction-dialog';
import { StatusBadge } from '../../../ui/status-badge/status-badge';
import {
  type CorrectionTarget,
  type PoolPlayerView,
  type PoolView,
  buildCorrectionTarget,
  buildPoolViews,
  listMoveTargets,
} from './pool-view.helper';

type BracketDialog = 'regenerate' | 'start' | 'launch' | 'delete';

const INFO_NO_POOLS =
  'Aucune poule générée. Elles sont supprimées à chaque changement d’inscription : générez-les à nouveau si besoin.';

@Component({
  selector: 'app-bracket-detail-page',
  imports: [
    Alert,
    CdkDrag,
    CdkDragHandle,
    CdkDropList,
    CdkDropListGroup,
    BracketRankingPanel,
    ConfirmDialog,
    FinalPhasePanel,
    Icon,
    LoadFailure,
    PageHeader,
    RouterLink,
    ScoreCorrectionDialog,
    StatusBadge,
  ],
  providers: [BracketDetailStore],
  templateUrl: './bracket-detail-page.html',
  styleUrl: './bracket-detail-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BracketDetailPage {
  readonly tournamentId = input.required<string>();
  readonly bracketId = input.required<string>();

  protected readonly store = inject(BracketDetailStore);
  protected readonly directory = inject(PlayerDirectoryStore);
  protected readonly icons = {
    gripVertical: GripVerticalIcon,
    pencil: PencilIcon,
    play: PlayIcon,
    shuffle: ShuffleIcon,
    trash: TrashIcon,
  };
  protected readonly noPoolsInfo = INFO_NO_POOLS;
  protected readonly poolViews = signal<readonly PoolView[]>([]);
  protected readonly dialog = signal<BracketDialog | null>(null);
  protected readonly isBusy = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly successMessage = signal<string | null>(null);
  protected readonly dialogErrorMessage = signal<string | null>(null);
  protected readonly correction = signal<CorrectionTarget | null>(null);
  protected readonly isCorrecting = signal(false);
  protected readonly correctionErrorMessage = signal<string | null>(null);
  protected readonly correctionViolations = signal<readonly string[]>([]);
  protected readonly correctionCascade = signal<CorrectionCascade | null>(null);
  protected readonly bracket = computed(() => this.store.detail()?.bracket ?? null);
  protected readonly statusPresentation = computed(() => {
    const bracket = this.bracket();
    return bracket === null ? null : BRACKET_STATUS_PRESENTATIONS[bracket.status];
  });
  protected readonly formatLabel = computed(() => {
    const bracket = this.bracket();
    return bracket === null ? '' : describeBracketFormat(bracket.format);
  });
  protected readonly rulesLabel = computed(() => {
    const bracket = this.bracket();
    return bracket === null ? '' : describeBracketRules(bracket);
  });
  protected readonly poolPhaseLabel = computed(() => {
    const poolPhase = this.bracket()?.poolPhase ?? null;
    return poolPhase === null ? null : describePoolPhase(poolPhase);
  });
  protected readonly isDraft = computed(() => this.bracket()?.status === 'BROUILLON');
  protected readonly hasPoolSection = computed(() => {
    const bracket = this.bracket();
    return bracket !== null && hasPools(bracket.format);
  });
  protected readonly isActive = computed(() => this.bracket()?.status === 'ACTIF');
  protected readonly isDirectBracket = computed(() => this.bracket()?.format === 'TABLEAU_DIRECT');
  protected readonly hasFinalPhase = computed(() => {
    const format = this.bracket()?.format;
    return this.isActive() && (format === 'POULES_PUIS_TABLEAU' || format === 'TABLEAU_DIRECT');
  });
  protected readonly hasPoolsFinalPhase = computed(
    () => this.bracket()?.format === 'POULES_PUIS_TABLEAU',
  );
  protected readonly hasGeneratedPools = computed(() => this.poolViews().length > 0);
  protected readonly playerSummary = computed(() => {
    const registeredPlayers = this.directory
      .players()
      .filter((player) => player.bracketIds.includes(this.bracketId()));
    const presentCount = registeredPlayers.filter(
      (player) => player.globalStatus === 'PRESENT',
    ).length;
    return `${formatCountLabel(registeredPlayers.length, 'joueur inscrit', 'joueurs inscrits')} · ${formatCountLabel(presentCount, 'présent', 'présents')}`;
  });
  protected readonly isNoPoolsInfoVisible = computed(
    () =>
      this.isDraft() &&
      !this.hasGeneratedPools() &&
      (this.bracket()?.registeredPlayerCount ?? 0) > 0,
  );

  private lastCorrectionSets: readonly SetScoreResponse[] = [];
  private readonly bracketList = inject(BracketListStore);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly roomStore = inject(RoomStore);
  private lastSeenRoomRevision = this.roomStore.revision();

  constructor() {
    effect(() => void this.bracketList.load(this.tournamentId()));
    effect(() => void this.store.load(this.tournamentId(), this.bracketId()));
    effect(() => {
      const detail = this.store.detail();
      const playersById = this.directory.playersById();
      this.poolViews.set(detail === null ? [] : buildPoolViews(detail, playersById));
    });
    effect(() => {
      const revision = this.roomStore.revision();
      if (revision > this.lastSeenRoomRevision && this.bracket()?.status === 'ACTIF') {
        void this.store.refresh();
      }
      this.lastSeenRoomRevision = revision;
    });
  }

  protected listTargets(pool: PoolView): PoolMoveTarget[] {
    return listMoveTargets(this.poolViews(), pool.id);
  }

  protected open(dialog: BracketDialog): void {
    this.dialogErrorMessage.set(null);
    this.dialog.set(dialog);
  }

  protected closeDialog(): void {
    this.dialog.set(null);
  }

  protected openCorrection(matchId: string): void {
    const detail = this.store.detail();
    const target =
      detail === null ? null : buildCorrectionTarget(detail, matchId, this.directory.playersById());
    this.openCorrectionTarget(target);
  }

  protected selectTreeNode(selection: TreeNodeSelection): void {
    const bracket = this.bracket();
    const target =
      bracket === null
        ? null
        : buildTreeCorrectionTarget(selection.node, {
            setsToWin: bracket.setsToWin,
            pointsPerSet: bracket.pointsPerSet,
          });
    if (target !== null) {
      this.openCorrectionTarget(target);
    }
  }

  private openCorrectionTarget(target: CorrectionTarget | null): void {
    this.correctionErrorMessage.set(null);
    this.correctionViolations.set([]);
    this.correctionCascade.set(null);
    this.correction.set(target);
  }

  protected closeCorrection(): void {
    this.correction.set(null);
  }

  protected confirmCorrectionInvalidation(): Promise<void> {
    return this.submitCorrection(this.lastCorrectionSets, true);
  }

  protected async submitCorrection(
    sets: readonly SetScoreResponse[],
    hasConfirmedInvalidation = false,
  ): Promise<void> {
    const target = this.correction();
    if (target === null || this.isCorrecting()) {
      return;
    }
    this.lastCorrectionSets = sets;
    this.correctionCascade.set(null);
    this.correctionErrorMessage.set(null);
    this.correctionViolations.set([]);
    this.isCorrecting.set(true);
    const result = await this.roomStore.correct(target.matchId, sets, hasConfirmedInvalidation);
    this.isCorrecting.set(false);
    if (result.isOk) {
      this.correction.set(null);
      this.successMessage.set('Score corrigé.');
      await this.store.refresh();
    } else {
      this.reportCorrectionFailure(result.failure);
    }
  }

  private reportCorrectionFailure(failure: ApiFailure): void {
    const cascade = extractCorrectionCascade(failure);
    if (cascade !== null) {
      this.correctionCascade.set(cascade);
      return;
    }
    const isScoreRefusal =
      failure.kind === 'api' && failure.code === API_ERROR_CODES.invalidMatchScore;
    if (isScoreRefusal && failure.violations.length > 0) {
      this.correctionViolations.set(failure.violations);
    } else {
      this.correctionErrorMessage.set(this.roomStore.describeFailure(failure));
    }
  }

  protected async generatePools(): Promise<void> {
    this.dialog.set(null);
    const result = await this.runAction(() => this.store.generatePools());
    if (result?.isOk) {
      this.successMessage.set('Poules générées.');
    }
  }

  protected async startBracket(): Promise<void> {
    this.dialogErrorMessage.set(null);
    const result = await this.runAction(() => this.store.start(), this.dialogErrorMessage);
    if (result?.isOk) {
      this.dialog.set(null);
    }
  }

  protected async launchBracket(): Promise<void> {
    this.dialogErrorMessage.set(null);
    const result = await this.runAction(() => this.store.start(), this.dialogErrorMessage);
    if (result?.isOk) {
      this.dialog.set(null);
      this.successMessage.set('Tableau lancé.');
    }
  }

  protected async deleteBracket(): Promise<void> {
    this.dialogErrorMessage.set(null);
    const result = await this.runAction(
      () => this.bracketList.remove(this.bracketId()),
      this.dialogErrorMessage,
    );
    if (result?.isOk) {
      await this.directory.refresh();
      await this.router.navigate(['/t', this.tournamentId(), 'admin', 'tableaux']);
    }
  }

  protected async moveFromSelect(player: PoolPlayerView, event: Event): Promise<void> {
    const select = event.target as HTMLSelectElement;
    const targetPoolId = readInputValue(event);
    select.value = '';
    if (targetPoolId !== '') {
      await this.movePlayer(player, targetPoolId);
    }
  }

  protected async drop(event: CdkDragDrop<string, string, string>): Promise<void> {
    if (event.previousContainer === event.container) {
      return;
    }
    const player = this.poolViews()
      .flatMap((pool) => pool.players)
      .find((candidate) => candidate.id === event.item.data);
    if (player !== undefined) {
      await this.movePlayer(player, event.container.data);
    }
  }

  private async movePlayer(player: PoolPlayerView, targetPoolId: string): Promise<void> {
    this.moveOptimistically(player.id, targetPoolId);
    const result = await this.runAction(() => this.store.movePlayer(player.id, targetPoolId));
    if (result?.isOk) {
      const targetName = this.poolViews().find((pool) => pool.id === targetPoolId)?.name ?? '';
      this.successMessage.set(`${player.name} déplacé vers la poule ${targetName}.`);
    } else {
      this.restorePools();
    }
    this.focusPlayerControl(player.id);
  }

  private moveOptimistically(playerId: string, targetPoolId: string): void {
    const movedPlayer = this.poolViews()
      .flatMap((pool) => pool.players)
      .find((candidate) => candidate.id === playerId);
    if (movedPlayer === undefined) {
      return;
    }
    this.poolViews.update((pools) =>
      pools.map((pool) => ({
        ...pool,
        players:
          pool.id === targetPoolId
            ? [...pool.players, movedPlayer]
            : pool.players.filter((candidate) => candidate.id !== playerId),
      })),
    );
  }

  private restorePools(): void {
    const detail = this.store.detail();
    this.poolViews.set(detail === null ? [] : buildPoolViews(detail, this.directory.playersById()));
  }

  private focusPlayerControl(playerId: string): void {
    afterNextRender(
      () =>
        this.host.nativeElement
          .querySelector<HTMLElement>(`[data-player-id="${playerId}"] select`)
          ?.focus(),
      { injector: this.injector },
    );
  }

  private async runAction(
    action: () => Promise<ApiResult<unknown>>,
    messageTarget = this.errorMessage,
  ): Promise<ApiResult<unknown> | null> {
    if (this.isBusy()) {
      return null;
    }
    this.isBusy.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);
    const result = await action();
    this.isBusy.set(false);
    if (!result.isOk) {
      messageTarget.set(describeBracketFailure(result.failure));
    }
    return result;
  }
}
