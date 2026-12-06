import type { HealthProbePort } from '@tablo/application';
import { sql, type Kysely } from 'kysely';
import type { DatabaseSchema } from './database-schema';

export class KyselyHealthProbe implements HealthProbePort {
  constructor(private readonly database: Kysely<DatabaseSchema>) {}

  async isDatabaseReachable(): Promise<boolean> {
    try {
      await sql`select 1`.execute(this.database);
      return true;
    } catch {
      return false;
    }
  }
}
