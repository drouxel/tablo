import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Icon } from '../icon/icon';
import { CircleAlertIcon, CircleCheckIcon } from '../icon/icons';

export type AlertTone = 'danger' | 'success' | 'warning';

@Component({
  selector: 'app-alert',
  imports: [Icon],
  templateUrl: './alert.html',
  styleUrl: './alert.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Alert {
  readonly tone = input<AlertTone>('danger');
  protected readonly icon = computed(() =>
    this.tone() === 'success' ? CircleCheckIcon : CircleAlertIcon,
  );
  protected readonly role = computed(() => (this.tone() === 'danger' ? 'alert' : 'status'));
}
