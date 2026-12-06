import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import { formatTableLabel } from '@tablo/domain';
import type { QueueRow } from '../../../core/room/call-queue.helper';
import { readInputValue } from '../../../core/forms/focus-first-invalid-field.helper';
import { Alert } from '../../../ui/alert/alert';
import { Icon } from '../../../ui/icon/icon';
import { LoaderIcon } from '../../../ui/icon/icons';
import { Modal } from '../../../ui/modal/modal';

/** Choix de la table d'un match de la file : la table libre la plus basse est proposée d'office. */
@Component({
  selector: 'app-assign-dialog',
  imports: [Alert, Icon, Modal],
  templateUrl: './assign-dialog.html',
  styleUrl: './assign-dialog.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AssignDialog {
  readonly row = input.required<QueueRow>();
  readonly freeTableNumbers = input.required<readonly number[]>();
  readonly isPending = input(false);
  readonly errorMessage = input<string | null>(null);
  readonly confirmed = output<number>();
  readonly cancelled = output();

  protected readonly loaderIcon = LoaderIcon;
  protected readonly formatTableLabel = formatTableLabel;
  protected readonly selectedTable = linkedSignal<readonly number[], number | null>({
    source: this.freeTableNumbers,
    computation: (tableNumbers, previous) =>
      previous?.value !== null && previous !== undefined && tableNumbers.includes(previous.value)
        ? previous.value
        : (tableNumbers[0] ?? null),
  });
  protected readonly hasFreeTable = computed(() => this.freeTableNumbers().length > 0);

  protected chooseTable(event: Event): void {
    this.selectedTable.set(Number(readInputValue(event)));
  }

  protected confirm(): void {
    const tableNumber = this.selectedTable();
    if (tableNumber !== null) {
      this.confirmed.emit(tableNumber);
    }
  }
}
