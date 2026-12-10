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
  output,
  untracked,
} from '@angular/core';
import { formatCountLabel } from '../../../core/format/count-label.helper';
import { describeFormImportSummary } from '../../../core/import/import-line-label.helper';
import { type ImportStep, ImportWizardStore } from '../../../core/import/import-wizard.store';
import { describeImportLineError } from '../../../core/players/player-labels.helper';
import { Alert } from '../../../ui/alert/alert';
import { Icon } from '../../../ui/icon/icon';
import { LoaderIcon } from '../../../ui/icon/icons';
import { Modal } from '../../../ui/modal/modal';
import { ImportStepBrackets } from './import/import-step-brackets';
import { ImportStepColumns } from './import/import-step-columns';
import { ImportStepPreview } from './import/import-step-preview';
import { ImportStepSource } from './import/import-step-source';

const STEP_TITLES: Readonly<Record<ImportStep, string>> = {
  source: 'Fichier',
  columns: 'Colonnes',
  brackets: 'Tableaux',
  preview: 'Aperçu',
};

/** Assistant d'import des inscriptions : fichier ou texte collé, colonnes, tableaux, aperçu, envoi. */
@Component({
  selector: 'app-players-import-dialog',
  imports: [
    Alert,
    Icon,
    Modal,
    ImportStepSource,
    ImportStepColumns,
    ImportStepBrackets,
    ImportStepPreview,
  ],
  providers: [ImportWizardStore],
  templateUrl: './players-import-dialog.html',
  styleUrl: './players-import-dialog.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlayersImportDialog {
  readonly tournamentId = input.required<string>();
  readonly closed = output();

  protected readonly store = inject(ImportWizardStore);
  protected readonly loaderIcon = LoaderIcon;
  protected readonly formatCountLabel = formatCountLabel;
  protected readonly describeImportLineError = describeImportLineError;
  protected readonly stepAnnouncement = computed(() => {
    const store = this.store;
    return `Étape ${store.stepNumber()} sur ${store.steps().length} : ${STEP_TITLES[store.step()]}`;
  });
  protected readonly stepTitle = computed(() => STEP_TITLES[this.store.step()]);
  protected readonly successSummary = computed(() => {
    const outcome = this.store.outcome();
    return outcome?.kind === 'success' ? outcome.summary : null;
  });
  protected readonly rejection = computed(() => {
    const outcome = this.store.outcome();
    return outcome?.kind === 'rejected' ? outcome : null;
  });
  protected readonly failureMessage = computed(() => {
    const outcome = this.store.outcome();
    return outcome?.kind === 'failed' ? outcome.message : null;
  });
  protected readonly sendLabel = computed(() => {
    const count = this.store.summary()?.playerCount ?? 0;
    return `Importer ${formatCountLabel(count, 'joueur', 'joueurs')}`;
  });
  protected readonly summaryCounters = computed(() => {
    const summary = this.store.summary();
    return summary === null ? [] : describeFormImportSummary(summary);
  });

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private hasRenderedFirstStep = false;

  constructor() {
    effect(() => {
      this.store.step();
      untracked(() => this.focusStepHeading());
    });
  }

  private focusStepHeading(): void {
    if (!this.hasRenderedFirstStep) {
      this.hasRenderedFirstStep = true;
      return;
    }
    afterNextRender(
      () => this.host.nativeElement.querySelector<HTMLElement>('[data-step-heading]')?.focus(),
      { injector: this.injector },
    );
  }
}
