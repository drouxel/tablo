import { HEALTH_PATH, healthResponseSchema } from '@tablo/contracts';
import { describe, expect, it } from 'vitest';
import { createTestServer } from '../../../test-support/create-test-server';

describe('GET /api/health', () => {
  it('reports ok when the database answers', async () => {
    const { server, dependencies } = await createTestServer();

    const response = await server.inject({ method: 'GET', url: HEALTH_PATH });

    expect(response.statusCode).toBe(200);
    expect(healthResponseSchema.parse(response.json())).toEqual({
      status: 'ok',
      isDatabaseReachable: true,
    });
    await server.close();
    await dependencies.database.destroy();
  });

  it('reports degraded with a 503 when the database is gone', async () => {
    const { server, dependencies } = await createTestServer();
    await dependencies.database.destroy();

    const response = await server.inject({ method: 'GET', url: HEALTH_PATH });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({ status: 'degraded', isDatabaseReachable: false });
    await server.close();
  });
});
