/** Sonde l'état des dépendances techniques de l'application. */
export interface HealthProbePort {
  isDatabaseReachable(): Promise<boolean>;
}
