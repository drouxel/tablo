import { describe, expect, it } from 'vitest';
import { createMigratedTestDatabase } from '../../../test-support/create-migrated-test-database';
import { resolveJwtSecret } from './resolve-jwt-secret';

describe('resolveJwtSecret', () => {
  it('returns the configured secret without touching the database', async () => {
    const database = await createMigratedTestDatabase();

    const secret = await resolveJwtSecret(database, 'configured-secret-of-32-characters!!');

    expect(secret).toBe('configured-secret-of-32-characters!!');
    await expect(database.selectFrom('instance_settings').selectAll().execute()).resolves.toEqual(
      [],
    );
    await database.destroy();
  });

  it('generates a strong secret once and keeps returning the persisted one', async () => {
    const database = await createMigratedTestDatabase();

    const firstSecret = await resolveJwtSecret(database, undefined);
    const secondSecret = await resolveJwtSecret(database, undefined);

    expect(firstSecret.length).toBeGreaterThanOrEqual(43);
    expect(secondSecret).toBe(firstSecret);
    await expect(
      database.selectFrom('instance_settings').selectAll().execute(),
    ).resolves.toHaveLength(1);
    await database.destroy();
  });
});
