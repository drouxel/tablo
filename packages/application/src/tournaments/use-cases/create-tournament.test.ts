import { describe, expect, it } from 'vitest';
import { InvalidTournamentConfigurationError } from '../errors';
import {
  FakeAccessTokenService,
  FakePinHasher,
  InMemoryTournamentStore,
  SequentialIdGenerator,
} from '../testing/fakes';
import { createTournament, type CreateTournamentCommand } from './create-tournament';

const VALID_COMMAND: CreateTournamentCommand = {
  name: '  Tournoi Interne Automne ',
  date: '2026-11-28',
  tableCount: 12,
  multiBracketPolicy: { kind: 'MAX_N', maximumBracketsPerPlayer: 2 },
  scoreEntryMode: 'HYBRID',
  pin: '2468',
};

function createDependencies() {
  const store = new InMemoryTournamentStore();
  const accessTokens = new FakeAccessTokenService();
  const dependencies = {
    tournamentWritePort: store,
    pinHasher: new FakePinHasher(),
    accessTokenIssuer: accessTokens,
    idGenerator: new SequentialIdGenerator('tournament'),
  };
  return { store, accessTokens, dependencies };
}

describe('createTournament', () => {
  it('stores the tournament with one free table per table number and a hashed PIN', async () => {
    const { store, dependencies } = createDependencies();

    const created = await createTournament(dependencies, VALID_COMMAND);

    expect(created.tournamentId).toBe('tournament-1');
    expect(store.tournaments.get('tournament-1')).toMatchObject({
      name: 'Tournoi Interne Automne',
      date: '2026-11-28',
      tableCount: 12,
      scoreEntryMode: 'HYBRID',
      refereePinHash: 'hashed:2468',
    });
    expect(store.tables.get('tournament-1')).toHaveLength(12);
    expect(store.tables.get('tournament-1')?.every((table) => table.status === 'LIBRE')).toBe(true);
    expect(store.tables.get('tournament-1')?.at(-1)).toEqual({ number: 12, status: 'LIBRE' });
  });

  it('opens a referee session on the first PIN version', async () => {
    const { accessTokens, dependencies } = createDependencies();

    const created = await createTournament(dependencies, VALID_COMMAND);

    await expect(accessTokens.verify(created.accessToken.token)).resolves.toEqual({
      tournamentId: 'tournament-1',
      refereePinVersion: 1,
    });
  });

  it('rejects an invalid configuration and a short PIN without storing anything', async () => {
    const { store, dependencies } = createDependencies();

    const rejection = createTournament(dependencies, {
      ...VALID_COMMAND,
      tableCount: 65,
      pin: '12',
    });

    await expect(rejection).rejects.toThrow(InvalidTournamentConfigurationError);
    await expect(rejection).rejects.toMatchObject({
      violations: ['TABLE_COUNT_OUT_OF_RANGE', 'PIN_TOO_SHORT'],
    });
    expect(store.tournaments.size).toBe(0);
  });
});
