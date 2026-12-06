import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { IconNode } from '../icon/icon-node';
import { Icon } from '../icon/icon';
import type { StatusTone } from './status-tone';

@Component({
  selector: 'app-status-badge',
  imports: [Icon],
  template:
    '<span class="badge" [attr.data-tone]="tone()"><app-icon [icon]="icon()" [size]="12" />{{ label() }}</span>',
  styleUrl: './status-badge.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StatusBadge {
  readonly label = input.required<string>();
  readonly tone = input.required<StatusTone>();
  readonly icon = input.required<IconNode>();
}
