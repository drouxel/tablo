import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { IMPORT_ROLE_OPTIONS } from '../../../../core/import/import-column-roles.helper';
import { ImportWizardStore } from '../../../../core/import/import-wizard.store';
import type { FullNameOrder, ImportColumnRole } from '@tablo/domain';
import { Alert } from '../../../../ui/alert/alert';

@Component({
  selector: 'app-import-step-columns',
  imports: [Alert],
  templateUrl: './import-step-columns.html',
  styleUrl: './import-step-columns.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ImportStepColumns {
  protected readonly store = inject(ImportWizardStore);
  protected readonly roleOptions = IMPORT_ROLE_OPTIONS;

  protected changeRole(columnIndex: number, event: Event): void {
    this.store.setColumnRole(
      columnIndex,
      (event.target as HTMLSelectElement).value as ImportColumnRole,
    );
  }

  protected changeOrder(order: FullNameOrder): void {
    this.store.setFullNameOrder(order);
  }

  protected hasFullName(): boolean {
    return this.store.columnRoles().includes('FULL_NAME');
  }
}
