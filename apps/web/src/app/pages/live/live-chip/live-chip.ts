import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Icon } from '../../../ui/icon/icon';
import type { IconNode } from '../../../ui/icon/icon-node';
import type { StatusTone } from '../../../ui/status-badge/status-tone';

/** Pastille d'état lisible de loin : icône, libellé et couleur ne portent jamais l'information seuls. */
@Component({
  selector: 'app-live-chip',
  imports: [Icon],
  template:
    '<span class="chip" [attr.data-tone]="tone()"><app-icon [icon]="icon()" [size]="20" />{{ label() }}</span>',
  styleUrl: './live-chip.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LiveChip {
  readonly label = input.required<string>();
  readonly tone = input.required<StatusTone>();
  readonly icon = input.required<IconNode>();
}
