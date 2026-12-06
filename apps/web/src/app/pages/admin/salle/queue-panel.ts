import { CdkDrag, CdkDragHandle, CdkDropList } from '@angular/cdk/drag-drop';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import type { CallQueueSortMode } from '@tablo/domain';
import {
  type QueueBracketOption,
  type QueueRow,
  type QueueView,
} from '../../../core/room/call-queue.helper';
import { readInputValue } from '../../../core/forms/focus-first-invalid-field.helper';
import { Icon } from '../../../ui/icon/icon';
import { CircleAlertIcon, GripVerticalIcon } from '../../../ui/icon/icons';

interface SortChoice {
  readonly mode: CallQueueSortMode;
  readonly label: string;
}

const SORT_CHOICES: readonly SortChoice[] = [
  { mode: 'BRACKET_ORDER', label: 'Ordre des tableaux' },
  { mode: 'LONGEST_REST', label: 'Repos le plus long' },
];
const NO_BRACKET_VALUE = '';

/** File d'appel : matchs prêts, joueurs occupés, filtre par tableau, tri et affectation à une table. */
@Component({
  selector: 'app-queue-panel',
  imports: [CdkDrag, CdkDragHandle, CdkDropList, Icon],
  templateUrl: './queue-panel.html',
  styleUrl: './queue-panel.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QueuePanel {
  readonly rows = input.required<readonly QueueRow[]>();
  readonly readyCount = input.required<number>();
  readonly brackets = input.required<readonly QueueBracketOption[]>();
  readonly view = input.required<QueueView>();
  readonly hasFreeTable = input.required<boolean>();
  readonly viewChanged = output<QueueView>();
  readonly assignRequested = output<string>();

  protected readonly circleAlertIcon = CircleAlertIcon;
  protected readonly gripVerticalIcon = GripVerticalIcon;
  protected readonly sortChoices = SORT_CHOICES;
  protected readonly noBracketValue = NO_BRACKET_VALUE;
  protected readonly selectedBracketValue = computed(
    () => this.view().bracketId ?? NO_BRACKET_VALUE,
  );
  protected readonly countLabel = computed(() => {
    const count = this.readyCount();
    return `${count} ${count > 1 ? 'matchs prêts' : 'match prêt'}`;
  });

  protected readonly refuseEntry = (): boolean => false;

  protected selectBracket(event: Event): void {
    const value = readInputValue(event);
    this.viewChanged.emit({ ...this.view(), bracketId: value === NO_BRACKET_VALUE ? null : value });
  }

  protected selectSort(sortMode: CallQueueSortMode): void {
    this.viewChanged.emit({ ...this.view(), sortMode });
  }

  protected isAssignDisabled(row: QueueRow): boolean {
    return row.isLocked || !this.hasFreeTable();
  }
}
