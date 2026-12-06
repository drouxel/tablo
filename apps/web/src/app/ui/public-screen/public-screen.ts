import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { RealtimeConnectionStatus } from '../../core/realtime/realtime-connection-status';
import { Alert } from '../alert/alert';
import { ConnectionStatus } from '../connection-status/connection-status';
import { ThemeToggle } from '../theme-toggle/theme-toggle';

/** Coque plein écran des pages mobiles publiques : état de connexion, thème, bandeau de coupure. */
@Component({
  selector: 'app-public-screen',
  imports: [Alert, ConnectionStatus, ThemeToggle],
  templateUrl: './public-screen.html',
  styleUrl: './public-screen.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PublicScreen {
  readonly connectionStatus = input.required<RealtimeConnectionStatus>();
  readonly announcement = input('');

  protected readonly isConnectionLost = computed(() => this.connectionStatus() === 'reconnecting');
}
