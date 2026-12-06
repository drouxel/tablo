import { randomBytes } from 'node:crypto';
import type { Kysely } from 'kysely';
import type { DatabaseSchema } from '../database/database-schema';

const JWT_SECRET_SETTING_KEY = 'jwt-secret';
const GENERATED_SECRET_BYTE_COUNT = 32;

/**
 * Retourne le secret de signature configuré ; à défaut, lit le secret persisté en base
 * ou en génère un au premier appel et le persiste.
 */
export async function resolveJwtSecret(
  database: Kysely<DatabaseSchema>,
  configuredSecret: string | undefined,
): Promise<string> {
  if (configuredSecret !== undefined) {
    return configuredSecret;
  }
  await database
    .insertInto('instance_settings')
    .values({
      key: JWT_SECRET_SETTING_KEY,
      value: randomBytes(GENERATED_SECRET_BYTE_COUNT).toString('base64url'),
    })
    .onConflict((conflict) => conflict.column('key').doNothing())
    .execute();
  const setting = await database
    .selectFrom('instance_settings')
    .select('value')
    .where('key', '=', JWT_SECRET_SETTING_KEY)
    .executeTakeFirstOrThrow();
  return setting.value;
}
