import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Icon } from '../../../ui/icon/icon';
import { CircleDashedIcon, PlayIcon } from '../../../ui/icon/icons';
import { ClipboardCheckIcon } from '../../../ui/icon/room-icons';
import type { TableCardView } from './table-card.helper';

/** Carte d'une table de la grille de la salle : libre, en cours ou à valider. */
@Component({
  selector: 'app-table-card',
  imports: [Icon],
  templateUrl: './table-card.html',
  styleUrl: './table-card.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TableCard {
  readonly card = input.required<TableCardView>();
  readonly opened = output<string>();

  protected readonly circleDashedIcon = CircleDashedIcon;
  protected readonly playIcon = PlayIcon;
  protected readonly clipboardCheckIcon = ClipboardCheckIcon;

  protected open(): void {
    const matchId = this.card().matchId;
    if (matchId !== null) {
      this.opened.emit(matchId);
    }
  }
}
