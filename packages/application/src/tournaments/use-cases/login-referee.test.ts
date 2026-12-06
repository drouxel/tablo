import { describe, expect, it } from 'vitest';
import { InvalidPinError, TournamentNotFoundError } from '../errors';
import { FakeAccessTokenService, FakePinHasher, InMemoryTournamentStore } from '../testing/fakes';
import { loginReferee } from './login-referee';

async function createStoreWithTournament() {
  const store = new InMemoryTournamentStore();
  await store.createWithTables({
    id: 'tournament-1',
    name: 'Tournoi',
    date: '2026-11-28',
    multiBracketPolicy: { kind: 'UNLIMITED' },
    scoreEntryMode: 'QR_CODE',
    refereePinHash: 'hashed:2468',
    tableNumbers: [1],
  });
  const accessTokens = new FakeAccessTokenService();
  const dependencies = {
    tournamentReadPort: store,
    pinHasher: new FakePinHasher(),
    accessTokenIssuer: accessTokens,
  };
  return { store, accessTokens, dependencies };
}

describe('loginReferee', () => {
  it('issues a token bound to the tournament and its current PIN version', async () => {
    const { store, accessTokens, dependencies } = await createStoreWithTournament();
    store.bumpPinVersion('tournament-1');

    const issued = await loginReferee(dependencies, 'tournament-1', '2468');

    await expect(accessTokens.verify(issued.token)).resolves.toEqual({
      tournamentId: 'tournament-1',
      refereePinVersion: 2,
    });
  });

  it('rejects a wrong PIN', async () => {
    const { dependencies } = await createStoreWithTournament();

    await expect(loginReferee(dependencies, 'tournament-1', '0000')).rejects.toThrow(
      InvalidPinError,
    );
  });

  it('rejects an unknown tournament', async () => {
    const { dependencies } = await createStoreWithTournament();

    await expect(loginReferee(dependencies, 'unknown', '2468')).rejects.toThrow(
      TournamentNotFoundError,
    );
  });
});
