import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { RealtimeConnectionStatus } from '../../core/realtime/realtime-connection-status';
import { describeConnectionStatus } from './connection-status.helper';
import { Icon } from '../icon/icon';
import { WifiIcon, WifiOffIcon } from '../icon/icons';

@Component({
  selector: 'app-connection-status',
  imports: [Icon],
  templateUrl: './connection-status.html',
  styleUrl: './connection-status.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConnectionStatus {
  protected readonly wifiIcon = WifiIcon;
  protected readonly wifiOffIcon = WifiOffIcon;
  readonly status = input.required<RealtimeConnectionStatus>();

  protected readonly presentation = computed(() => describeConnectionStatus(this.status()));
}
