import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { describeDelimiter } from '../../../../core/import/import-column-roles.helper';
import { readImportFile } from '../../../../core/import/import-file.helper';
import { ImportWizardStore } from '../../../../core/import/import-wizard.store';
import { formatCountLabel } from '../../../../core/format/count-label.helper';
import { Alert } from '../../../../ui/alert/alert';

@Component({
  selector: 'app-import-step-source',
  imports: [Alert],
  templateUrl: './import-step-source.html',
  styleUrl: './import-step-source.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ImportStepSource {
  protected readonly store = inject(ImportWizardStore);
  protected readonly describeDelimiter = describeDelimiter;
  protected readonly formatCountLabel = formatCountLabel;

  protected async chooseFile(event: Event): Promise<void> {
    const file = (event.target as HTMLInputElement).files?.item(0) ?? null;
    if (file === null) {
      return;
    }
    try {
      this.store.loadFile(await readImportFile(file));
    } catch {
      this.store.failFileRead();
    }
  }

  protected pasteText(event: Event): void {
    this.store.loadPastedText((event.target as HTMLTextAreaElement).value);
  }

  protected toggleHeaderRow(event: Event): void {
    this.store.setHasHeaderRow((event.target as HTMLInputElement).checked);
  }
}
