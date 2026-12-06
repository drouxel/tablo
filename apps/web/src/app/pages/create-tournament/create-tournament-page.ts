import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import { describeGenericFailure } from '../../core/api/api-failure.helper';
import { formatLocalIsoDate } from '../../core/format/iso-date.helper';
import {
  focusFirstInvalidField,
  readInputValue,
} from '../../core/forms/focus-first-invalid-field.helper';
import { ThemeService } from '../../core/theme/theme.service';
import { TournamentCreationService } from '../../core/tournament/tournament-creation.service';
import {
  type MultiBracketPolicyKind,
  MULTI_BRACKET_POLICY_OPTIONS,
  SCORE_ENTRY_MODE_OPTIONS,
} from '../../core/tournament/tournament-labels.helper';
import { Alert } from '../../ui/alert/alert';
import { Brand } from '../../ui/brand/brand';
import { buildDescribedBy } from '../../ui/form-field/described-by.helper';
import { FormField } from '../../ui/form-field/form-field';
import { LoadFailure } from '../../ui/load-failure/load-failure';
import {
  CREATE_TOURNAMENT_FIELD_ORDER,
  type CreateTournamentFieldErrors,
  type CreateTournamentFieldName,
  type CreateTournamentFormValues,
  buildCreateTournamentRequest,
  buildInitialFormValues,
  validateCreateTournamentForm,
} from './create-tournament-form.validator';
import {
  CREATE_TOURNAMENT_ERROR_MESSAGES,
  CREATE_TOURNAMENT_FIELD_HINTS,
  resolveCreationFailure,
} from './create-tournament-messages.helper';
import { Icon } from '../../ui/icon/icon';
import { LoaderIcon } from '../../ui/icon/icons';

type TextFieldName = Exclude<keyof CreateTournamentFormValues, 'policyKind' | 'scoreEntryMode'>;
type InstanceStatus = 'loading' | 'ready' | 'error';

@Component({
  selector: 'app-create-tournament-page',
  imports: [Alert, Brand, FormField, Icon, LoadFailure],
  templateUrl: './create-tournament-page.html',
  styleUrl: './create-tournament-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CreateTournamentPage {
  protected readonly loaderIcon = LoaderIcon;
  private readonly creationService = inject(TournamentCreationService);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  protected readonly policyOptions = MULTI_BRACKET_POLICY_OPTIONS;
  protected readonly scoreEntryModeOptions = SCORE_ENTRY_MODE_OPTIONS;
  protected readonly values = signal(buildInitialFormValues(formatLocalIsoDate(new Date())));
  protected readonly fieldErrors = signal<CreateTournamentFieldErrors>({});
  protected readonly formMessage = signal<string | null>(null);
  protected readonly instanceStatus = signal<InstanceStatus>('loading');
  protected readonly instanceFailureMessage = signal('');
  protected readonly isCreationKeyRequired = signal(false);
  protected readonly isSubmitting = signal(false);
  protected readonly isMaximumBracketsFieldVisible = computed(
    () => this.values().policyKind === 'MAX_N',
  );
  protected readonly errorMessages = computed(() => this.describeFieldErrors());

  constructor() {
    inject(ThemeService).useRouteDefault('light');
    void this.loadInstanceInfo();
  }

  protected updateTextField(fieldName: TextFieldName, event: Event): void {
    this.values.update((current) => ({ ...current, [fieldName]: readInputValue(event) }));
    this.clearFieldError(fieldName);
  }

  protected selectPolicyKind(policyKind: MultiBracketPolicyKind): void {
    this.values.update((current) => ({ ...current, policyKind }));
  }

  protected selectScoreEntryMode(
    scoreEntryMode: CreateTournamentFormValues['scoreEntryMode'],
  ): void {
    this.values.update((current) => ({ ...current, scoreEntryMode }));
  }

  protected ariaInvalid(fieldName: CreateTournamentFieldName): 'true' | null {
    return this.errorMessages()[fieldName] === undefined ? null : 'true';
  }

  protected describedBy(fieldName: CreateTournamentFieldName): string | null {
    return buildDescribedBy(`create-${fieldName}`, {
      hasHint: CREATE_TOURNAMENT_FIELD_HINTS[fieldName] !== undefined,
      hasError: this.errorMessages()[fieldName] !== undefined,
    });
  }

  protected hintOf(fieldName: CreateTournamentFieldName): string | null {
    return CREATE_TOURNAMENT_FIELD_HINTS[fieldName] ?? null;
  }

  protected async loadInstanceInfo(): Promise<void> {
    this.instanceStatus.set('loading');
    const result = await this.creationService.fetchInstanceInfo();
    if (result.isOk) {
      this.isCreationKeyRequired.set(result.value.isCreationKeyRequired);
      this.instanceStatus.set('ready');
      return;
    }
    this.instanceFailureMessage.set(describeGenericFailure(result.failure));
    this.instanceStatus.set('error');
  }

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    if (this.isSubmitting()) {
      return;
    }
    const fieldErrors = validateCreateTournamentForm(this.values(), this.isCreationKeyRequired());
    this.showErrors(fieldErrors, null);
    if (Object.keys(fieldErrors).length === 0) {
      await this.createTournament();
    }
  }

  private async createTournament(): Promise<void> {
    this.isSubmitting.set(true);
    const values = this.values();
    const creationKey = this.isCreationKeyRequired() ? values.creationKey.trim() : null;
    const result = await this.creationService.createTournament(
      buildCreateTournamentRequest(values),
      creationKey,
    );
    this.isSubmitting.set(false);
    if (result.isOk) {
      await this.router.navigate(['/t', result.value.tournamentId, 'admin']);
      return;
    }
    const outcome = resolveCreationFailure(result.failure);
    this.showErrors(outcome.fieldErrors, outcome.formMessage);
  }

  private showErrors(fieldErrors: CreateTournamentFieldErrors, formMessage: string | null): void {
    this.fieldErrors.set(fieldErrors);
    this.formMessage.set(formMessage);
    if (Object.keys(fieldErrors).length > 0) {
      afterNextRender(() => focusFirstInvalidField(this.host.nativeElement), {
        injector: this.injector,
      });
    }
  }

  private clearFieldError(fieldName: CreateTournamentFieldName): void {
    this.fieldErrors.update((current) => {
      const remaining = { ...current };
      delete remaining[fieldName];
      return remaining;
    });
  }

  private describeFieldErrors(): Partial<Record<CreateTournamentFieldName, string>> {
    const messages: Partial<Record<CreateTournamentFieldName, string>> = {};
    for (const fieldName of CREATE_TOURNAMENT_FIELD_ORDER) {
      const errorCode = this.fieldErrors()[fieldName];
      if (errorCode !== undefined) {
        messages[fieldName] = CREATE_TOURNAMENT_ERROR_MESSAGES[errorCode];
      }
    }
    return messages;
  }
}
