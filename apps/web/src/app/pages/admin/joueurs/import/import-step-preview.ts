import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import {
  describeFormImportLine,
  isFormImportAnomaly,
} from '../../../../core/import/import-line-label.helper';
import { ImportWizardStore } from '../../../../core/import/import-wizard.store';
import { Alert } from '../../../../ui/alert/alert';

@Component({
  selector: 'app-import-step-preview',
  imports: [Alert],
  templateUrl: './import-step-preview.html',
  styleUrl: './import-step-preview.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ImportStepPreview {
  readonly counters = input.required<readonly string[]>();

  protected readonly store = inject(ImportWizardStore);
  protected readonly describeLine = describeFormImportLine;
  protected readonly isAnomalyOnly = signal(false);
  protected readonly isBlankShown = signal(false);
  protected readonly visibleLines = computed(() =>
    (this.store.result()?.lines ?? []).filter((line) => {
      if (line.status === 'BLANK') {
        return this.isBlankShown() && !this.isAnomalyOnly();
      }
      return !this.isAnomalyOnly() || isFormImportAnomaly(line);
    }),
  );

  protected toggleAnomalyOnly(event: Event): void {
    this.isAnomalyOnly.set((event.target as HTMLInputElement).checked);
  }

  protected toggleBlankShown(event: Event): void {
    this.isBlankShown.set((event.target as HTMLInputElement).checked);
  }

  protected toggleExcluded(lineNumber: number, event: Event): void {
    this.store.setLineExcluded(lineNumber, (event.target as HTMLInputElement).checked);
  }
}
