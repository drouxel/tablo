import type { HealthProbePort } from '../ports/health-probe.port';

export interface SystemHealth {
  readonly status: 'ok' | 'degraded';
  readonly isDatabaseReachable: boolean;
}

/** Retourne `ok` quand toutes les dépendances répondent, `degraded` sinon. */
export async function getSystemHealth(healthProbe: HealthProbePort): Promise<SystemHealth> {
  const isDatabaseReachable = await healthProbe.isDatabaseReachable();
  return { status: isDatabaseReachable ? 'ok' : 'degraded', isDatabaseReachable };
}
