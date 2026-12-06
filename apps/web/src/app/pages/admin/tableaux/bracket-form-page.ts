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
  untracked,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { POINTS_PER_SET_OPTIONS, SETS_TO_WIN_OPTIONS, type BracketFormat } from '@tablo/domain';
import { BracketListStore } from '../../../core/brackets/bracket-list.store';
import {
  BRACKET_FORMAT_OPTIONS,
  describeBracketRules,
} from '../../../core/brackets/bracket-labels.helper';
import {
  focusFirstInvalidField,
  readInputValue,
} from '../../../core/forms/focus-first-invalid-field.helper';
import { formatCountLabel } from '../../../core/format/count-label.helper';
import { AdminTournamentStore } from '../../../core/tournament/admin-tournament.store';
import { Alert } from '../../../ui/alert/alert';
import { buildDescribedBy } from '../../../ui/form-field/described-by.helper';
import { FormField } from '../../../ui/form-field/form-field';
import { Icon } from '../../../ui/icon/icon';
import { ArrowLeftIcon, LoaderIcon } from '../../../ui/icon/icons';
import { LoadFailure } from '../../../ui/load-failure/load-failure';
import { PageHeader } from '../../../ui/page-header/page-header';
import {
  BRACKET_ERROR_MESSAGES,
  BRACKET_FIELD_HINTS,
  resolveBracketSaveFailure,
} from './bracket-form-messages.helper';
import {
  BRACKET_FIELD_ORDER,
  type BracketFieldErrors,
  type BracketFieldName,
  type BracketFormValues,
  buildBracketFormValues,
  buildBracketRequest,
  buildInitialBracketFormValues,
  clampQualifiersPerPool,
  listQualifierOptions,
  validateBracketForm,
} from './bracket-form.validator';

type TextFieldName =
  'name' | 'setsToWin' | 'pointsPerSet' | 'exclusiveGroup' | 'poolSize' | 'qualifiersPerPool';
type CheckboxName = 'hasConsolation' | 'hasMainFullRanking' | 'hasConsolationFullRanking';

@Component({
  selector: 'app-bracket-form-page',
  imports: [Alert, FormField, Icon, LoadFailure, PageHeader, RouterLink],
  templateUrl: './bracket-form-page.html',
  styleUrl: './bracket-form-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BracketFormPage {
  readonly tournamentId = input.required<string>();
  readonly bracketId = input<string | undefined>();

  protected readonly store = inject(BracketListStore);
  protected readonly tournamentStore = inject(AdminTournamentStore);
  protected readonly arrowLeftIcon = ArrowLeftIcon;
  protected readonly loaderIcon = LoaderIcon;
  protected readonly formatOptions = BRACKET_FORMAT_OPTIONS;
  protected readonly setsToWinOptions = SETS_TO_WIN_OPTIONS;
  protected readonly pointsPerSetOptions = POINTS_PER_SET_OPTIONS;
  protected readonly poolSizeOptions = [3, 4];
  protected readonly values = signal<BracketFormValues>(buildInitialBracketFormValues());
  protected readonly fieldErrors = signal<BracketFieldErrors>({});
  protected readonly formMessage = signal<string | null>(null);
  protected readonly isSubmitting = signal(false);
  protected readonly isEditing = computed(() => this.bracketId() !== undefined);
  protected readonly editedBracket = computed(() => {
    const bracketId = this.bracketId();
    return bracketId === undefined ? null : (this.store.bracketsById().get(bracketId) ?? null);
  });
  protected readonly isExclusiveGroupEnabled = computed(
    () => this.tournamentStore.view()?.multiBracketPolicy.kind === 'EXCLUSIVE_GROUPS',
  );
  protected readonly hasPoolSettings = computed(
    () => this.values().format === 'POULES_PUIS_TABLEAU',
  );
  protected readonly qualifierOptions = computed(() =>
    listQualifierOptions(this.values().poolSize),
  );
  protected readonly isReady = computed(
    () => this.store.status() === 'ready' && this.tournamentStore.status() === 'ready',
  );
  protected readonly errorMessages = computed(() => this.describeFieldErrors());
  protected readonly registeredPlayersNote = computed(() => {
    const count = this.editedBracket()?.registeredPlayerCount ?? 0;
    return count === 0
      ? null
      : `${formatCountLabel(count, 'joueur inscrit', 'joueurs inscrits')}. Enregistrer supprime les poules déjà générées.`;
  });
  protected readonly rulesPreview = computed(() =>
    describeBracketRules({
      setsToWin: Number(this.values().setsToWin),
      pointsPerSet: Number(this.values().pointsPerSet),
    }),
  );

  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private hasLoadedValues = false;

  constructor() {
    effect(() => void this.store.load(this.tournamentId()));
    effect(() => {
      const bracket = this.editedBracket();
      if (bracket !== null && !this.hasLoadedValues) {
        this.hasLoadedValues = true;
        untracked(() => this.values.set(buildBracketFormValues(bracket)));
      }
    });
  }

  protected updateTextField(fieldName: TextFieldName, event: Event): void {
    const value = readInputValue(event);
    this.values.update((current) => ({ ...current, [fieldName]: value }));
    if (fieldName === 'poolSize') {
      this.values.update((current) => ({
        ...current,
        qualifiersPerPool: clampQualifiersPerPool(current.qualifiersPerPool, value),
      }));
    }
    this.clearFieldError(fieldName);
  }

  protected selectFormat(format: BracketFormat): void {
    this.values.update((current) => ({ ...current, format }));
    this.clearFieldError('format');
  }

  protected toggleCheckbox(checkboxName: CheckboxName, event: Event): void {
    const isChecked = (event.target as HTMLInputElement).checked;
    this.values.update((current) => ({
      ...current,
      [checkboxName]: isChecked,
      ...(checkboxName === 'hasConsolation' && !isChecked
        ? { hasConsolationFullRanking: false }
        : {}),
    }));
    this.clearFieldError('hasConsolationFullRanking');
  }

  protected ariaInvalid(fieldName: BracketFieldName): 'true' | null {
    return this.errorMessages()[fieldName] === undefined ? null : 'true';
  }

  protected describedBy(fieldName: BracketFieldName): string | null {
    return buildDescribedBy(`bracket-${fieldName}`, {
      hasHint: BRACKET_FIELD_HINTS[fieldName] !== undefined,
      hasError: this.errorMessages()[fieldName] !== undefined,
    });
  }

  protected hintOf(fieldName: BracketFieldName): string | null {
    return BRACKET_FIELD_HINTS[fieldName] ?? null;
  }

  protected loadFailureMessage(): string {
    return this.store.status() === 'error'
      ? this.store.failureMessage()
      : this.tournamentStore.failureMessage();
  }

  protected retryFailedStores(): void {
    if (this.store.status() === 'error') {
      void this.store.retry();
    }
    if (this.tournamentStore.status() === 'error') {
      void this.tournamentStore.retry();
    }
  }

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    if (this.isSubmitting()) {
      return;
    }
    const fieldErrors = validateBracketForm(this.values(), this.isExclusiveGroupEnabled());
    this.showErrors(fieldErrors, null);
    if (Object.keys(fieldErrors).length === 0) {
      await this.save();
    }
  }

  private async save(): Promise<void> {
    this.isSubmitting.set(true);
    const request = buildBracketRequest(this.values(), this.isExclusiveGroupEnabled());
    const editedBracket = this.editedBracket();
    const result =
      editedBracket === null
        ? await this.store.create(request)
        : await this.store.update(editedBracket.id, request);
    this.isSubmitting.set(false);
    if (result.isOk) {
      await this.router.navigate(['/t', this.tournamentId(), 'admin', 'tableaux', result.value.id]);
      return;
    }
    const outcome = resolveBracketSaveFailure(result.failure);
    this.showErrors(outcome.fieldErrors, outcome.formMessage);
  }

  private showErrors(fieldErrors: BracketFieldErrors, formMessage: string | null): void {
    this.fieldErrors.set(fieldErrors);
    this.formMessage.set(formMessage);
    if (Object.keys(fieldErrors).length > 0) {
      afterNextRender(() => focusFirstInvalidField(this.host.nativeElement), {
        injector: this.injector,
      });
    }
  }

  private clearFieldError(fieldName: BracketFieldName): void {
    this.fieldErrors.update((current) => {
      const remaining = { ...current };
      delete remaining[fieldName];
      return remaining;
    });
  }

  private describeFieldErrors(): Partial<Record<BracketFieldName, string>> {
    const messages: Partial<Record<BracketFieldName, string>> = {};
    for (const fieldName of BRACKET_FIELD_ORDER) {
      const errorCode = this.fieldErrors()[fieldName];
      if (errorCode !== undefined) {
        messages[fieldName] = BRACKET_ERROR_MESSAGES[errorCode];
      }
    }
    return messages;
  }
}
