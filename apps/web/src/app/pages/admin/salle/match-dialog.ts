import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { API_ERROR_CODES, type RoomMatch, type SetScoreResponse } from '@tablo/contracts';
import { formatTableLabel } from '@tablo/domain';
import type { ApiFailure } from '../../../core/api/api-failure';
import {
  type CorrectionCascade,
  extractCorrectionCascade,
} from '../../../core/room/correction-cascade.helper';
import { readInputValue } from '../../../core/forms/focus-first-invalid-field.helper';
import {
  findWinnerName,
  formatSetPoints,
  formatSetsScore,
  listMatchSets,
} from '../../../core/room/match-format.helper';
import { MATCH_STATUS_PRESENTATIONS } from '../../../core/room/match-status.helper';
import { type RoomCommandResult, RoomStore } from '../../../core/room/room.store';
import { Alert } from '../../../ui/alert/alert';
import { CorrectionCascadeNotice } from '../../../ui/correction-cascade-notice/correction-cascade-notice';
import { Icon } from '../../../ui/icon/icon';
import { BanIcon, LoaderIcon, PrinterIcon } from '../../../ui/icon/icons';
import {
  ArrowRightLeftIcon,
  CheckIcon,
  SquarePenIcon,
  Undo2Icon,
} from '../../../ui/icon/room-icons';
import { Modal } from '../../../ui/modal/modal';
import { SetScoreForm } from '../../../ui/set-score-form/set-score-form';
import { StatusBadge } from '../../../ui/status-badge/status-badge';
import {
  type MatchDialogAction,
  type MatchDialogMode,
  describeActionSuccess,
  describeMatchDialogHeading,
  listMatchActions,
} from './match-dialog.helper';

export interface MatchDialogOutcome {
  readonly isSuccess: boolean;
  readonly message: string;
}

/** Fenêtre d'un match : détail du score et actions permises par son statut. */
@Component({
  selector: 'app-match-dialog',
  imports: [Alert, CorrectionCascadeNotice, Icon, Modal, RouterLink, SetScoreForm, StatusBadge],
  templateUrl: './match-dialog.html',
  styleUrl: './match-dialog.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MatchDialog {
  readonly match = input.required<RoomMatch>();
  readonly tournamentId = input.required<string>();
  readonly initialMode = input<MatchDialogMode>('view');
  readonly isSheetAvailable = input(false);
  readonly closed = output();
  readonly outcomeReported = output<MatchDialogOutcome>();

  protected readonly icons = {
    arrowRightLeft: ArrowRightLeftIcon,
    ban: BanIcon,
    check: CheckIcon,
    loader: LoaderIcon,
    printer: PrinterIcon,
    squarePen: SquarePenIcon,
    undo: Undo2Icon,
  };
  protected readonly mode = linkedSignal<MatchDialogMode>(() => this.initialMode());
  protected readonly isPending = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly serverViolations = signal<readonly string[]>([]);
  protected readonly cascade = signal<CorrectionCascade | null>(null);
  private lastCorrectionSets: readonly SetScoreResponse[] = [];
  protected readonly selectedTable = signal<number | null>(null);
  protected readonly selectedForfeitPlayerId = signal<string | null>(null);

  protected readonly store = inject(RoomStore);
  protected readonly heading = computed(() =>
    describeMatchDialogHeading(this.match(), this.mode()),
  );
  protected readonly statusPresentation = computed(
    () => MATCH_STATUS_PRESENTATIONS[this.match().status],
  );
  protected readonly actions = computed(() =>
    listMatchActions(this.match(), this.isSheetAvailable()),
  );
  protected readonly sets = computed(() => listMatchSets(this.match()));
  protected readonly setsLabel = computed(() => formatSetPoints(this.sets()));
  protected readonly scoreLabel = computed(() => formatSetsScore(this.sets()));
  protected readonly winnerName = computed(() => findWinnerName(this.match()));
  protected readonly isForfeit = computed(() => this.match().forfeitedPlayerId !== null);
  protected readonly rules = computed(() => ({
    setsToWin: this.match().setsToWin,
    pointsPerSet: this.match().pointsPerSet,
  }));
  protected readonly otherFreeTables = computed(() =>
    this.store.freeTableNumbers().filter((tableNumber) => tableNumber !== this.match().tableNumber),
  );
  protected readonly chosenTable = computed(
    () => this.selectedTable() ?? this.otherFreeTables()[0] ?? null,
  );
  protected readonly tableLabel = computed(() => {
    const tableNumber = this.match().tableNumber;
    return tableNumber === null ? null : formatTableLabel(tableNumber);
  });
  protected readonly sheetQueryParams = computed(() => ({ matchIds: this.match().matchId }));
  protected readonly formatTableLabel = formatTableLabel;

  protected has(action: MatchDialogAction): boolean {
    return this.actions().includes(action);
  }

  protected show(mode: MatchDialogMode): void {
    this.errorMessage.set(null);
    this.cascade.set(null);
    this.serverViolations.set([]);
    this.mode.set(mode);
  }

  protected chooseTable(event: Event): void {
    this.selectedTable.set(Number(readInputValue(event)));
  }

  protected validate(): Promise<void> {
    const match = this.match();
    return this.run('validate', match, () => this.store.validate(match.matchId, null));
  }

  protected submitScore(sets: readonly SetScoreResponse[]): Promise<void> {
    const match = this.match();
    const mode = this.mode();
    if (mode === 'correct-result') {
      return this.correctResult(match, sets, false);
    }
    const action = mode === 'enter-score' ? 'enter-score' : 'correct-and-validate';
    return this.run(action, match, () => this.store.validate(match.matchId, sets));
  }

  protected confirmInvalidation(): Promise<void> {
    return this.correctResult(this.match(), this.lastCorrectionSets, true);
  }

  private correctResult(
    match: RoomMatch,
    sets: readonly SetScoreResponse[],
    hasConfirmedInvalidation: boolean,
  ): Promise<void> {
    this.lastCorrectionSets = sets;
    return this.run('correct-result', match, () =>
      this.store.correct(match.matchId, sets, hasConfirmedInvalidation),
    );
  }

  protected reject(): Promise<void> {
    const match = this.match();
    return this.run('reject', match, () => this.store.rejectScore(match.matchId));
  }

  protected unassign(): Promise<void> {
    const match = this.match();
    return this.run('unassign', match, () => this.store.unassign(match.matchId));
  }

  protected move(): Promise<void> {
    const match = this.match();
    const tableNumber = this.chosenTable();
    if (tableNumber === null) {
      return Promise.resolve();
    }
    return this.run(
      'move',
      match,
      () => this.store.move(match.matchId, tableNumber),
      formatTableLabel(tableNumber),
    );
  }

  protected forfeit(): Promise<void> {
    const match = this.match();
    const forfeitedPlayer = [match.player1, match.player2].find(
      (player) => player.id === this.selectedForfeitPlayerId(),
    );
    if (forfeitedPlayer === undefined) {
      return Promise.resolve();
    }
    return this.run(
      'forfeit',
      match,
      () => this.store.forfeit(match.matchId, forfeitedPlayer.id),
      forfeitedPlayer.displayName,
    );
  }

  private async run(
    action: MatchDialogAction,
    match: RoomMatch,
    command: () => Promise<RoomCommandResult>,
    detail = '',
  ): Promise<void> {
    if (this.isPending()) {
      return;
    }
    this.isPending.set(true);
    this.errorMessage.set(null);
    this.serverViolations.set([]);
    this.cascade.set(null);
    const result = await command();
    this.isPending.set(false);
    if (result.isOk) {
      this.outcomeReported.emit({
        isSuccess: true,
        message: describeActionSuccess(action, match, detail),
      });
      this.closed.emit();
      return;
    }
    this.reportFailure(result.failure);
  }

  private reportFailure(failure: ApiFailure): void {
    const cascade = extractCorrectionCascade(failure);
    if (cascade !== null) {
      this.cascade.set(cascade);
      return;
    }
    const isScoreRefusal =
      failure.kind === 'api' && failure.code === API_ERROR_CODES.invalidMatchScore;
    if (isScoreRefusal && failure.violations.length > 0) {
      this.serverViolations.set(failure.violations);
      return;
    }
    const message = this.store.describeFailure(failure);
    this.errorMessage.set(message);
    this.outcomeReported.emit({ isSuccess: false, message });
  }
}
