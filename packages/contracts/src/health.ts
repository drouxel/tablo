import { boolean, enum as enumeration, object, type z } from 'zod/mini';

export const healthResponseSchema = object({
  status: enumeration(['ok', 'degraded']),
  isDatabaseReachable: boolean(),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;

export const HEALTH_PATH = '/api/health';
