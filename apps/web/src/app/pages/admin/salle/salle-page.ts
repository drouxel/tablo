import {
  type CdkDrag,
  type CdkDragDrop,
  CdkDropList,
  CdkDropListGroup,
} from '@angular/cdk/drag-drop';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { SCORE_SUBMITTED_EVENT_TYPE } from '@tablo/contracts';
import { formatTableLabel } from '@tablo/domain';
import { formatIsoDateWithWeekday } from '../../../core/format/iso-date.helper';
import { AdminEventStreamService } from '../../../core/realtime/admin-event-stream.service';
import {
  DEFAULT_QUEUE_VIEW,
  type QueueRow,
  type QueueView,
  arrangeQueue,
  buildQueueRows,
  describeCallNextBlocker,
  findLowestFreeTableNumber,
  findNextCallableRow,
  listQueueBrackets,
} from '../../../core/room/call-queue.helper';
import { formatSynchronizationAge } from '../../../core/room/match-format.helper';
import { type RoomCommandResult, RoomStore } from '../../../core/room/room.store';
import { listLiveMatches } from '../../../core/room/room-snapshot.helper';
import { ScoreAlertSound } from '../../../core/room/score-alert-sound.service';
import { ClockService } from '../../../core/time/clock.service';
import { AdminTournamentStore } from '../../../core/tournament/admin-tournament.store';
import { Alert } from '../../../ui/alert/alert';
import { ConfirmDialog } from '../../../ui/confirm-dialog/confirm-dialog';
import { Icon } from '../../../ui/icon/icon';
import { PrinterIcon } from '../../../ui/icon/icons';
import { ClipboardCheckIcon, MegaphoneIcon } from '../../../ui/icon/room-icons';
import { LoadFailure } from '../../../ui/load-failure/load-failure';
import { PageHeader } from '../../../ui/page-header/page-header';
import { AssignDialog } from './assign-dialog';
import { MatchDialog, type MatchDialogOutcome } from './match-dialog';
import type { MatchDialogMode } from './match-dialog.helper';
import { PendingPanel } from './pending-panel';
import { QueuePanel } from './queue-panel';
import { ResultsPanel } from './results-panel';
import { buildPendingItems, buildResultItems } from './room-panel.helper';
import { TableCard } from './table-card';
import { buildTableCards } from './table-card.helper';

interface Feedback {
  readonly tone: 'success' | 'danger';
  readonly message: string;
}

interface OpenedMatch {
  readonly matchId: string;
  readonly mode: MatchDialogMode;
}

@Component({
  selector: 'app-salle-page',
  imports: [
    Alert,
    AssignDialog,
    CdkDropList,
    CdkDropListGroup,
    ConfirmDialog,
    Icon,
    LoadFailure,
    MatchDialog,
    PageHeader,
    PendingPanel,
    QueuePanel,
    ResultsPanel,
    RouterLink,
    TableCard,
  ],
  providers: [ClockService],
  templateUrl: './salle-page.html',
  styleUrl: './salle-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SallePage {
  readonly tournamentId = input.required<string>();

  protected readonly megaphoneIcon = MegaphoneIcon;
  protected readonly printerIcon = PrinterIcon;
  protected readonly clipboardCheckIcon = ClipboardCheckIcon;
  protected readonly store = inject(RoomStore);
  protected readonly sound = inject(ScoreAlertSound);
  protected readonly queueView = signal<QueueView>(DEFAULT_QUEUE_VIEW);
  protected readonly feedback = signal<Feedback | null>(null);
  protected readonly openedMatch = signal<OpenedMatch | null>(null);
  protected readonly assignedMatchId = signal<string | null>(null);
  protected readonly rejectedMatchId = signal<string | null>(null);
  protected readonly isAssigning = signal(false);
  protected readonly assignErrorMessage = signal<string | null>(null);

  private readonly tournament = inject(AdminTournamentStore);
  private readonly stream = inject(AdminEventStreamService);
  private readonly clock = inject(ClockService);

  protected readonly subtitle = computed(() => {
    const view = this.tournament.view();
    if (view === null) {
      return null;
    }
    const lastSynchronizedAt = this.stream.lastEventAt() ?? this.store.lastLoadedAt();
    const age = formatSynchronizationAge(lastSynchronizedAt, this.clock.now());
    const date = formatIsoDateWithWeekday(view.date);
    return age === null ? date : `${date} · ${age}`;
  });
  protected readonly tableCards = computed(() =>
    buildTableCards(this.store.tables(), this.clock.now()),
  );
  protected readonly queueRows = computed(() =>
    buildQueueRows(
      arrangeQueue(this.store.queue(), this.queueView(), this.clock.now()),
      this.clock.now(),
    ),
  );
  protected readonly queueBrackets = computed(() => listQueueBrackets(this.store.queue()));
  protected readonly hasFreeTable = computed(() => this.store.freeTableNumbers().length > 0);
  protected readonly callNextBlocker = computed(() =>
    describeCallNextBlocker(this.store.tables(), this.queueRows()),
  );
  protected readonly pendingItems = computed(() =>
    buildPendingItems(this.store.pendingValidation(), this.store.newPendingMatchIds()),
  );
  protected readonly resultItems = computed(() => buildResultItems(this.store.recentResults()));
  protected readonly isSheetAvailable = computed(() => {
    const scoreEntryMode = this.tournament.view()?.scoreEntryMode;
    return scoreEntryMode === 'PAPER_SHEET' || scoreEntryMode === 'HYBRID';
  });
  protected readonly liveMatchIds = computed(() =>
    listLiveMatches(this.store.tables()).map((match) => match.matchId),
  );
  protected readonly sheetQueryParams = computed(() => ({
    matchIds: this.liveMatchIds().join(','),
  }));
  protected readonly selectedMatch = computed(() => {
    const opened = this.openedMatch();
    return opened === null ? null : this.store.findMatch(opened.matchId);
  });
  protected readonly assignedRow = computed(
    () => this.queueRows().find((row) => row.entry.matchId === this.assignedMatchId()) ?? null,
  );
  protected readonly rejectedMatch = computed(() => {
    const matchId = this.rejectedMatchId();
    return matchId === null ? null : this.store.findMatch(matchId);
  });
  protected readonly formatTableLabel = formatTableLabel;

  protected readonly canEnterTable = (_drag: CdkDrag, drop: CdkDropList<number>): boolean =>
    this.store.freeTableNumbers().includes(drop.data);

  constructor() {
    effect(() => {
      const opened = this.openedMatch();
      if (opened !== null && this.store.status() === 'ready' && this.selectedMatch() === null) {
        this.openedMatch.set(null);
      }
    });
    this.stream.events$.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (event.type === SCORE_SUBMITTED_EVENT_TYPE) {
        this.sound.playIfEnabled();
      }
    });
  }

  protected openMatch(matchId: string, mode: MatchDialogMode = 'view'): void {
    this.openedMatch.set({ matchId, mode });
  }

  protected closeMatch(): void {
    this.openedMatch.set(null);
  }

  protected reportOutcome(outcome: MatchDialogOutcome): void {
    this.feedback.set({ tone: outcome.isSuccess ? 'success' : 'danger', message: outcome.message });
  }

  protected dismissFeedback(): void {
    this.feedback.set(null);
  }

  protected openAssignment(matchId: string): void {
    this.assignErrorMessage.set(null);
    this.assignedMatchId.set(matchId);
  }

  protected closeAssignment(): void {
    this.assignedMatchId.set(null);
  }

  protected async confirmAssignment(tableNumber: number): Promise<void> {
    const row = this.assignedRow();
    if (row === null || this.isAssigning()) {
      return;
    }
    this.isAssigning.set(true);
    this.assignErrorMessage.set(null);
    const isAssigned = await this.assign(row, tableNumber);
    this.isAssigning.set(false);
    if (isAssigned) {
      this.assignedMatchId.set(null);
    } else {
      this.assignErrorMessage.set(this.feedback()?.message ?? null);
    }
  }

  protected async dropOnTable(event: CdkDragDrop<number, unknown, string>): Promise<void> {
    if (event.previousContainer === event.container) {
      return;
    }
    const row = this.queueRows().find((candidate) => candidate.entry.matchId === event.item.data);
    if (row !== undefined) {
      await this.assign(row, event.container.data);
    }
  }

  protected async callNext(): Promise<void> {
    const row = findNextCallableRow(this.queueRows());
    const tableNumber = findLowestFreeTableNumber(this.store.tables());
    if (row !== null && tableNumber !== null) {
      await this.assign(row, tableNumber);
    }
  }

  protected async validateFromList(matchId: string): Promise<void> {
    const match = this.store.findMatch(matchId);
    const tableLabel = match?.tableNumber == null ? '' : formatTableLabel(match.tableNumber);
    const result = await this.store.validate(matchId, null);
    this.report(result, `Match validé. ${tableLabel} est libre.`);
  }

  protected askRejection(matchId: string): void {
    this.rejectedMatchId.set(matchId);
  }

  protected cancelRejection(): void {
    this.rejectedMatchId.set(null);
  }

  protected async confirmRejection(): Promise<void> {
    const match = this.rejectedMatch();
    this.rejectedMatchId.set(null);
    if (match !== null) {
      const tableLabel = match.tableNumber === null ? '' : formatTableLabel(match.tableNumber);
      const result = await this.store.rejectScore(match.matchId);
      this.report(result, `Score rejeté. Le match repasse en cours sur ${tableLabel}.`);
    }
  }

  private async assign(row: QueueRow, tableNumber: number): Promise<boolean> {
    const result = await this.store.assign(row.entry.matchId, tableNumber);
    this.report(result, `${row.title} : appelé sur ${formatTableLabel(tableNumber)}.`);
    return result.isOk;
  }

  private report(result: RoomCommandResult, successMessage: string): void {
    this.feedback.set(
      result.isOk
        ? { tone: 'success', message: successMessage }
        : { tone: 'danger', message: this.store.describeFailure(result.failure) },
    );
  }
}
