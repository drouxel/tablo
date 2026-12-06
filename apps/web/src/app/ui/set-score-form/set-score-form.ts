import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
  afterNextRender,
  Injector,
} from '@angular/core';
import type { SetScoreResponse } from '@tablo/contracts';
import type { MatchScoreRules } from '@tablo/domain';
import {
  focusFirstInvalidField,
  readInputValue,
} from '../../core/forms/focus-first-invalid-field.helper';
import { Alert } from '../alert/alert';
import { Icon } from '../icon/icon';
import { LoaderIcon } from '../icon/icons';
import {
  type SetRowInput,
  countMaximumSets,
  createSetRows,
  evaluateSetRows,
  mapServerViolations,
} from './set-score-form.helper';

type PointsField = 'player1Points' | 'player2Points';

const INCOMPLETE_ROW_MESSAGE = 'Saisissez les deux scores de la manche.';
const EMPTY_VIOLATIONS: readonly string[] = [];

let nextFormIdentifier = 0;

/** Formulaire de score manche par manche : validation en direct, vainqueur calculé et erreurs du serveur. */
@Component({
  selector: 'app-set-score-form',
  imports: [Alert, Icon],
  templateUrl: './set-score-form.html',
  styleUrl: './set-score-form.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SetScoreForm {
  readonly rules = input.required<MatchScoreRules>();
  readonly player1Name = input.required<string>();
  readonly player2Name = input.required<string>();
  readonly initialSets = input<readonly SetScoreResponse[]>([]);
  readonly serverViolations = input<readonly string[]>(EMPTY_VIOLATIONS);
  readonly isPending = input(false);
  readonly submitLabel = input.required<string>();
  readonly submitted = output<readonly SetScoreResponse[]>();
  readonly cancelled = output();

  protected readonly loaderIcon = LoaderIcon;
  protected readonly formId = `set-score-form-${(nextFormIdentifier += 1)}`;
  protected readonly setsToWin = computed(() => this.rules().setsToWin);
  protected readonly rows = linkedSignal<readonly SetRowInput[]>(() =>
    createSetRows(untracked(this.initialSets), this.setsToWin()),
  );
  protected readonly hasAttemptedSubmit = signal(false);
  protected readonly isServerFeedbackVisible = linkedSignal(() => {
    this.serverViolations();
    return true;
  });
  protected readonly state = computed(() => evaluateSetRows(this.rows(), this.rules()));
  protected readonly serverMessages = computed(() =>
    this.isServerFeedbackVisible()
      ? mapServerViolations(this.serverViolations(), this.rules())
      : { rowMessages: new Map<number, string>(), formMessages: [] as readonly string[] },
  );
  protected readonly canAddRow = computed(
    () => this.rows().length < countMaximumSets(this.setsToWin()),
  );
  protected readonly winnerLabel = computed(() => {
    const winnerSide = this.state().winnerSide;
    if (winnerSide === null) {
      return null;
    }
    return winnerSide === 1 ? this.player1Name() : this.player2Name();
  });
  protected readonly rowMessages = computed(() =>
    this.rows().map((_row, index) => this.pickRowMessage(index)),
  );

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  protected updatePoints(rowIndex: number, field: PointsField, event: Event): void {
    const value = readInputValue(event);
    this.isServerFeedbackVisible.set(false);
    this.rows.update((rows) =>
      rows.map((row, index) => (index === rowIndex ? { ...row, [field]: value } : row)),
    );
  }

  protected addRow(): void {
    this.rows.update((rows) => [...rows, { player1Points: '', player2Points: '' }]);
  }

  protected removeLastRow(): void {
    this.isServerFeedbackVisible.set(false);
    this.rows.update((rows) => rows.slice(0, -1));
  }

  protected submit(event: Event): void {
    event.preventDefault();
    const sets = this.state().sets;
    this.hasAttemptedSubmit.set(true);
    if (sets === null) {
      afterNextRender(() => focusFirstInvalidField(this.host.nativeElement), {
        injector: this.injector,
      });
      return;
    }
    this.submitted.emit(sets);
  }

  protected isRowInvalid(rowIndex: number): boolean {
    return this.rowMessages()[rowIndex] !== null;
  }

  private pickRowMessage(rowIndex: number): string | null {
    const liveMessage = this.state().rowMessages[rowIndex] ?? null;
    if (liveMessage !== null) {
      return liveMessage;
    }
    const serverMessage = this.serverMessages().rowMessages.get(rowIndex) ?? null;
    if (serverMessage !== null) {
      return serverMessage;
    }
    const isIncomplete = this.state().incompleteRowNumbers.includes(rowIndex + 1);
    return this.hasAttemptedSubmit() && isIncomplete ? INCOMPLETE_ROW_MESSAGE : null;
  }
}
