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
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import type { PublicMatchView } from '@tablo/contracts';
import type { SetScore } from '@tablo/domain';
import {
  focusFirstInvalidField,
  readInputValue,
} from '../../../core/forms/focus-first-invalid-field.helper';
import {
  type SubmitScoreFailure,
  describeSubmitScoreFailure,
} from '../../../core/public-match/submit-score-failure.helper';
import { Alert } from '../../../ui/alert/alert';
import { Icon } from '../../../ui/icon/icon';
import { formatSetsScore } from '../match-presentation.helper';
import { SendIcon, Undo2Icon } from '../match-icons';
import { CircleAlertIcon } from '../../../ui/icon/icons';
import {
  type ScoreEntryRow,
  type ScoreSide,
  type SetDraft,
  buildScoreEntryView,
  describeSendHint,
  removeLastSetDraft,
  updateSetDraft,
} from './score-entry.helper';

/** Saisie du score d'un match manche par manche, validée avec les règles sportives du serveur. */
@Component({
  selector: 'app-score-entry-form',
  imports: [Alert, Icon],
  templateUrl: './score-entry-form.html',
  styleUrl: './score-entry-form.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ScoreEntryForm {
  readonly match = input.required<PublicMatchView>();
  readonly isSending = input(false);
  readonly failure = input<SubmitScoreFailure | null>(null);
  readonly submitRequested = output<readonly SetScore[]>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly failureBox = viewChild<ElementRef<HTMLElement>>('failureBox');

  protected readonly undoIcon = Undo2Icon;
  protected readonly sendIcon = SendIcon;
  protected readonly errorIcon = CircleAlertIcon;
  protected readonly drafts = linkedSignal<string, readonly SetDraft[]>({
    source: () => this.match().matchId,
    computation: () => [],
  });
  protected readonly serverViolations = linkedSignal(() => {
    const failure = this.failure();
    return failure?.kind === 'invalid-score' ? failure.violations : [];
  });
  protected readonly focusedSetNumber = signal<number | null>(null);
  protected readonly view = computed(() =>
    buildScoreEntryView(this.drafts(), this.match(), this.serverViolations()),
  );
  protected readonly scoreText = computed(() =>
    formatSetsScore(this.view().setsWon.player1, this.view().setsWon.player2),
  );
  protected readonly failureMessage = computed(() => {
    const failure = this.failure();
    return failure === null ? null : describeSubmitScoreFailure(failure);
  });
  protected readonly failureTone = computed(() =>
    this.failure()?.kind === 'state-changed' ? 'warning' : 'danger',
  );
  protected readonly fields = computed(() => [
    { side: 'player1' as const, playerName: this.match().player1.displayName },
    { side: 'player2' as const, playerName: this.match().player2.displayName },
  ]);
  protected readonly scoreAnnouncement = computed(() => {
    const { player1, player2 } = this.view().setsWon;
    return `Manches gagnées : ${this.match().player1.displayName} ${player1}, ${this.match().player2.displayName} ${player2}.`;
  });
  protected readonly sendHint = computed(() => describeSendHint(this.view(), this.match()));

  constructor() {
    effect(() => {
      if (this.failure() !== null) {
        afterNextRender(() => this.focusFailure(), { injector: this.injector });
      }
    });
  }

  protected isErrorVisible(row: ScoreEntryRow): boolean {
    const isTyping =
      this.focusedSetNumber() === row.setNumber && this.serverViolations().length === 0;
    return row.errorMessage !== null && !isTyping;
  }

  protected readPointsText(row: ScoreEntryRow, side: ScoreSide): string {
    return side === 'player1' ? row.player1Text : row.player2Text;
  }

  protected updatePoints(event: Event, setIndex: number, side: ScoreSide): void {
    const input = event.target as HTMLInputElement;
    const updatedDrafts = updateSetDraft(this.drafts(), setIndex, side, readInputValue(event));
    input.value = updatedDrafts[setIndex]?.[`${side}Text`] ?? '';
    this.serverViolations.set([]);
    this.drafts.set(updatedDrafts);
  }

  protected undoLastSet(): void {
    this.serverViolations.set([]);
    this.drafts.update(removeLastSetDraft);
  }

  protected submit(event: Event): void {
    event.preventDefault();
    const view = this.view();
    if (view.canSend && !this.isSending()) {
      this.submitRequested.emit(view.sets);
    }
  }

  private focusFailure(): void {
    const isFocusedOnField = focusFirstInvalidField(this.host.nativeElement);
    if (!isFocusedOnField) {
      this.failureBox()?.nativeElement.focus();
    }
  }
}
