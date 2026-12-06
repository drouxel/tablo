import { getSystemHealth, type HealthProbePort } from '@tablo/application';
import { HEALTH_PATH, type HealthResponse } from '@tablo/contracts';
import type { FastifyInstance } from 'fastify';

export function registerHealthRoute(server: FastifyInstance, healthProbe: HealthProbePort): void {
  server.get(HEALTH_PATH, async (_request, reply) => {
    const health: HealthResponse = await getSystemHealth(healthProbe);
    return reply.code(health.status === 'ok' ? 200 : 503).send(health);
  });
}
