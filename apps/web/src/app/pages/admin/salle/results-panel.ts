import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Icon } from '../../../ui/icon/icon';
import { PencilIcon } from '../../../ui/icon/icons';
import type { ResultItemView } from './room-panel.helper';

/** Les derniers matchs terminés, avec leur score et la correction des matchs joués. */
@Component({
  selector: 'app-results-panel',
  imports: [Icon],
  templateUrl: './results-panel.html',
  styleUrl: './results-panel.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResultsPanel {
  readonly items = input.required<readonly ResultItemView[]>();
  readonly isBusy = input.required<boolean>();
  readonly correctRequested = output<string>();

  protected readonly pencilIcon = PencilIcon;
}
