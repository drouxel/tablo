import type { RealtimeConnectionStatus } from '../../core/realtime/realtime-connection-status';

export type ConnectionStatusTone = 'neutral' | 'success' | 'warning';

export interface ConnectionStatusPresentation {
  readonly label: string;
  readonly tone: ConnectionStatusTone;
  readonly isLinkLost: boolean;
}

const PRESENTATION_BY_STATUS: Readonly<
  Record<RealtimeConnectionStatus, ConnectionStatusPresentation>
> = {
  connecting: { label: 'Connexion en cours', tone: 'neutral', isLinkLost: false },
  connected: { label: 'Connecté', tone: 'success', isLinkLost: false },
  reconnecting: { label: 'Reconnexion', tone: 'warning', isLinkLost: true },
};

export function describeConnectionStatus(
  status: RealtimeConnectionStatus,
): ConnectionStatusPresentation {
  return PRESENTATION_BY_STATUS[status];
}
