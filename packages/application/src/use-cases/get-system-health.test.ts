import { describe, expect, it } from 'vitest';
import { getSystemHealth } from './get-system-health';

describe('getSystemHealth', () => {
  it('reports ok when the database is reachable', async () => {
    const health = await getSystemHealth({ isDatabaseReachable: () => Promise.resolve(true) });

    expect(health).toEqual({ status: 'ok', isDatabaseReachable: true });
  });

  it('reports degraded when the database is unreachable', async () => {
    const health = await getSystemHealth({ isDatabaseReachable: () => Promise.resolve(false) });

    expect(health).toEqual({ status: 'degraded', isDatabaseReachable: false });
  });
});
