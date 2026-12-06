import type {
  DomainEventJournalPort,
  JournalEntry,
  TableRecord,
  TableRepository,
} from '@tablo/application';
import type { Kysely } from 'kysely';
import type { DatabaseSchema } from '../database/database-schema';

export class KyselyTableRepository implements TableRepository {
  constructor(private readonly database: Kysely<DatabaseSchema>) {}

  async find(tournamentId: string, tableNumber: number): Promise<TableRecord | undefined> {
    const row = await this.database
      .selectFrom('tournament_tables')
      .select(['number', 'status'])
      .where('tournament_id', '=', tournamentId)
      .where('number', '=', tableNumber)
      .executeTakeFirst();
    return row === undefined
      ? undefined
      : { number: row.number, status: row.status === 'OCCUPEE' ? 'OCCUPEE' : 'LIBRE' };
  }

  async occupy(tournamentId: string, tableNumber: number, matchId: string): Promise<void> {
    await this.database
      .updateTable('tournament_tables')
      .set({ status: 'OCCUPEE', match_id: matchId })
      .where('tournament_id', '=', tournamentId)
      .where('number', '=', tableNumber)
      .execute();
  }

  async release(tournamentId: string, tableNumber: number): Promise<void> {
    await this.database
      .updateTable('tournament_tables')
      .set({ status: 'LIBRE', match_id: null })
      .where('tournament_id', '=', tournamentId)
      .where('number', '=', tableNumber)
      .execute();
  }
}

export class KyselyDomainEventJournal implements DomainEventJournalPort {
  constructor(private readonly database: Kysely<DatabaseSchema>) {}

  async append(tournamentId: string, entries: readonly JournalEntry[]): Promise<void> {
    if (entries.length === 0) {
      return;
    }
    await this.database
      .insertInto('domain_events')
      .values(
        entries.map((entry) => ({
          tournament_id: tournamentId,
          type: entry.type,
          payload: JSON.stringify(entry.payload),
          occurred_at: entry.occurredAt,
        })),
      )
      .execute();
  }
}
