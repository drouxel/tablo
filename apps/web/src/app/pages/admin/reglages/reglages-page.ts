import { DOCUMENT } from '@angular/common';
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
import { RouterLink } from '@angular/router';
import { API_ERROR_CODES } from '@tablo/contracts';
import { describeGenericFailure, isApiFailureWithCode } from '../../../core/api/api-failure.helper';
import { formatIsoDate } from '../../../core/format/iso-date.helper';
import {
  focusFirstInvalidField,
  readInputValue,
} from '../../../core/forms/focus-first-invalid-field.helper';
import { AdminTournamentStore } from '../../../core/tournament/admin-tournament.store';
import {
  INVALID_PUBLIC_BASE_URL_MESSAGE,
  resolveEffectiveBaseUrl,
  validatePublicBaseUrlInput,
} from '../../../core/tournament/public-base-url.helper';
import {
  describeMultiBracketPolicy,
  describeScoreEntryMode,
} from '../../../core/tournament/tournament-labels.helper';
import { Alert } from '../../../ui/alert/alert';
import { buildDescribedBy } from '../../../ui/form-field/described-by.helper';
import { FormField } from '../../../ui/form-field/form-field';
import { LoadFailure } from '../../../ui/load-failure/load-failure';
import { PageHeader } from '../../../ui/page-header/page-header';
import { Icon } from '../../../ui/icon/icon';
import { PrinterIcon, RotateCcwIcon, SaveIcon } from '../../../ui/icon/icons';

export const BASE_URL_SAVED_MESSAGE = 'URL enregistrée.';
export const BASE_URL_RESET_MESSAGE = 'URL par défaut rétablie.';
export const BASE_URL_CUSTOMIZED_HINT =
  "URL personnalisée pour ce tournoi. Enregistrez-la avant d'imprimer.";
export const BASE_URL_DEFAULT_HINT = "Adresse par défaut. Enregistrez-la avant d'imprimer.";
const BASE_URL_FIELD_ID = 'settings-public-base-url';

@Component({
  selector: 'app-reglages-page',
  imports: [Alert, FormField, Icon, LoadFailure, PageHeader, RouterLink],
  templateUrl: './reglages-page.html',
  styleUrl: './reglages-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReglagesPage {
  protected readonly saveIcon = SaveIcon;
  protected readonly rotateCcwIcon = RotateCcwIcon;
  protected readonly printerIcon = PrinterIcon;
  readonly tournamentId = input.required<string>();

  private readonly document = inject(DOCUMENT);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  protected readonly store = inject(AdminTournamentStore);
  protected readonly baseUrlFieldId = BASE_URL_FIELD_ID;
  protected readonly baseUrlInput = signal('');
  protected readonly baseUrlErrorMessage = signal<string | null>(null);
  protected readonly baseUrlSuccessMessage = signal<string | null>(null);
  protected readonly isSaving = signal(false);
  protected readonly recap = computed(() => this.buildRecap());
  protected readonly isBaseUrlCustomized = computed(
    () => this.store.view()?.isPublicBaseUrlCustomized === true,
  );
  protected readonly baseUrlHint = computed(() =>
    this.isBaseUrlCustomized() ? BASE_URL_CUSTOMIZED_HINT : BASE_URL_DEFAULT_HINT,
  );

  constructor() {
    effect(() => {
      const view = this.store.view();
      if (view !== null) {
        const currentOrigin = this.document.location.origin;
        untracked(() =>
          this.baseUrlInput.set(resolveEffectiveBaseUrl(view.publicBaseUrl, currentOrigin)),
        );
      }
    });
  }

  protected updateBaseUrl(event: Event): void {
    this.baseUrlInput.set(readInputValue(event));
    this.baseUrlErrorMessage.set(null);
    this.baseUrlSuccessMessage.set(null);
  }

  protected ariaInvalid(): 'true' | null {
    return this.baseUrlErrorMessage() === null ? null : 'true';
  }

  protected describedBy(): string | null {
    return buildDescribedBy(BASE_URL_FIELD_ID, {
      hasHint: true,
      hasError: this.baseUrlErrorMessage() !== null,
    });
  }

  protected async saveBaseUrl(event: Event): Promise<void> {
    event.preventDefault();
    const baseUrlInput = validatePublicBaseUrlInput(this.baseUrlInput());
    if (baseUrlInput.isValid) {
      await this.applyBaseUrl(baseUrlInput.publicBaseUrl, BASE_URL_SAVED_MESSAGE);
    } else {
      this.showBaseUrlError(baseUrlInput.errorMessage);
    }
  }

  protected async resetBaseUrl(): Promise<void> {
    await this.applyBaseUrl(null, BASE_URL_RESET_MESSAGE);
  }

  private async applyBaseUrl(publicBaseUrl: string | null, successMessage: string): Promise<void> {
    if (this.isSaving()) {
      return;
    }
    this.isSaving.set(true);
    this.baseUrlSuccessMessage.set(null);
    const result = await this.store.updatePublicBaseUrl(this.tournamentId(), publicBaseUrl);
    this.isSaving.set(false);
    if (result.isOk) {
      this.baseUrlErrorMessage.set(null);
      this.baseUrlSuccessMessage.set(successMessage);
    } else if (isApiFailureWithCode(result.failure, API_ERROR_CODES.invalidPublicBaseUrl)) {
      this.showBaseUrlError(INVALID_PUBLIC_BASE_URL_MESSAGE);
    } else {
      this.showBaseUrlError(describeGenericFailure(result.failure));
    }
  }

  private showBaseUrlError(errorMessage: string): void {
    this.baseUrlErrorMessage.set(errorMessage);
    afterNextRender(() => focusFirstInvalidField(this.host.nativeElement), {
      injector: this.injector,
    });
  }

  private buildRecap(): readonly { label: string; value: string }[] {
    const view = this.store.view();
    if (view === null) {
      return [];
    }
    return [
      { label: 'Nom', value: view.name },
      { label: 'Date', value: formatIsoDate(view.date) },
      { label: 'Tables', value: String(view.tableCount) },
      {
        label: 'Politique multi-tableaux',
        value: describeMultiBracketPolicy(view.multiBracketPolicy),
      },
      { label: 'Remontée des scores', value: describeScoreEntryMode(view.scoreEntryMode) },
    ];
  }
}
