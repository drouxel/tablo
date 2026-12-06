import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  type OnInit,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { API_ERROR_CODES, type Player } from '@tablo/contracts';
import type { ApiFailure } from '../../../core/api/api-failure';
import {
  focusFirstInvalidField,
  readInputValue,
} from '../../../core/forms/focus-first-invalid-field.helper';
import { PlayerDirectoryStore } from '../../../core/players/player-directory.store';
import { describePlayerActionFailure } from '../../../core/players/player-failure.helper';
import { PLAYER_VIOLATION_MESSAGES } from '../../../core/players/player-labels.helper';
import { Alert } from '../../../ui/alert/alert';
import { buildDescribedBy } from '../../../ui/form-field/described-by.helper';
import { FormField } from '../../../ui/form-field/form-field';
import { Icon } from '../../../ui/icon/icon';
import { LoaderIcon } from '../../../ui/icon/icons';
import { Modal } from '../../../ui/modal/modal';
import {
  PLAYER_FIELD_ORDER,
  type PlayerFieldErrors,
  type PlayerFieldName,
  type PlayerFormValues,
  buildInitialPlayerFormValues,
  buildPlayerRequest,
  mapPlayerViolations,
  validatePlayerForm,
} from './player-form.validator';

const RATING_HINT = 'Entier supérieur ou égal à 0. Vide : 0.';
const INVALID_FORM_MESSAGE = 'Certaines informations sont invalides. Vérifiez le formulaire.';

@Component({
  selector: 'app-player-form-dialog',
  imports: [Alert, FormField, Icon, Modal],
  templateUrl: './player-form-dialog.html',
  styleUrl: './player-form-dialog.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlayerFormDialog implements OnInit {
  readonly player = input<Player | null>(null);
  readonly saved = output<Player>();
  readonly closed = output();

  protected readonly loaderIcon = LoaderIcon;
  protected readonly ratingHint = RATING_HINT;
  protected readonly values = signal<PlayerFormValues>(buildInitialPlayerFormValues(null));
  protected readonly fieldErrors = signal<PlayerFieldErrors>({});
  protected readonly formMessage = signal<string | null>(null);
  protected readonly isSubmitting = signal(false);
  protected readonly isEditing = computed(() => this.player() !== null);
  protected readonly errorMessages = computed(() => this.describeFieldErrors());

  private readonly directory = inject(PlayerDirectoryStore);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  ngOnInit(): void {
    this.values.set(buildInitialPlayerFormValues(this.player()));
  }

  protected updateField(fieldName: PlayerFieldName, event: Event): void {
    this.values.update((current) => ({ ...current, [fieldName]: readInputValue(event) }));
    this.fieldErrors.update((current) => {
      const remaining = { ...current };
      delete remaining[fieldName];
      return remaining;
    });
  }

  protected ariaInvalid(fieldName: PlayerFieldName): 'true' | null {
    return this.errorMessages()[fieldName] === undefined ? null : 'true';
  }

  protected describedBy(fieldName: PlayerFieldName): string | null {
    return buildDescribedBy(`player-form-${fieldName}`, {
      hasHint: fieldName === 'rating',
      hasError: this.errorMessages()[fieldName] !== undefined,
    });
  }

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    if (this.isSubmitting()) {
      return;
    }
    const fieldErrors = validatePlayerForm(this.values());
    this.showErrors(fieldErrors, null);
    if (Object.keys(fieldErrors).length === 0) {
      await this.save();
    }
  }

  private async save(): Promise<void> {
    this.isSubmitting.set(true);
    const request = buildPlayerRequest(this.values());
    const editedPlayer = this.player();
    const result =
      editedPlayer === null
        ? await this.directory.create(request)
        : await this.directory.update(editedPlayer.id, request);
    this.isSubmitting.set(false);
    if (result.isOk) {
      this.saved.emit(result.value);
    } else {
      this.showFailure(result.failure);
    }
  }

  private showFailure(failure: ApiFailure): void {
    if (failure.kind !== 'api' || failure.code !== API_ERROR_CODES.invalidPlayer) {
      this.showErrors({}, describePlayerActionFailure(failure));
      return;
    }
    const mapping = mapPlayerViolations(failure.violations, this.values());
    const isExplained =
      !mapping.hasUnmappedViolation && Object.keys(mapping.fieldErrors).length > 0;
    this.showErrors(mapping.fieldErrors, isExplained ? null : INVALID_FORM_MESSAGE);
  }

  private showErrors(fieldErrors: PlayerFieldErrors, formMessage: string | null): void {
    this.fieldErrors.set(fieldErrors);
    this.formMessage.set(formMessage);
    if (Object.keys(fieldErrors).length > 0) {
      afterNextRender(() => focusFirstInvalidField(this.host.nativeElement), {
        injector: this.injector,
      });
    }
  }

  private describeFieldErrors(): Partial<Record<PlayerFieldName, string>> {
    const messages: Partial<Record<PlayerFieldName, string>> = {};
    for (const fieldName of PLAYER_FIELD_ORDER) {
      const violation = this.fieldErrors()[fieldName];
      if (violation !== undefined) {
        messages[fieldName] = PLAYER_VIOLATION_MESSAGES[violation];
      }
    }
    return messages;
  }
}
