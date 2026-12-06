import { describe, expect, it } from 'vitest';
import { UnauthorizedError } from '../errors';
import { FakeAccessTokenService, InMemoryTournamentStore } from '../testing/fakes';
import { authorizeReferee } from './authorize-referee';

async function createContext() {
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
  const dependencies = { tournamentReadPort: store, accessTokenVerifier: accessTokens };
  return { store, accessTokens, dependencies };
}

describe('authorizeReferee', () => {
  it('accepts a token issued for this tournament and the current PIN version', async () => {
    const { accessTokens, dependencies } = await createContext();
    const { token } = await accessTokens.issue({
      tournamentId: 'tournament-1',
      refereePinVersion: 1,
    });

    await expect(authorizeReferee(dependencies, 'tournament-1', token)).resolves.toBeUndefined();
  });

  it('rejects a missing token', async () => {
    const { dependencies } = await createContext();

    await expect(authorizeReferee(dependencies, 'tournament-1', undefined)).rejects.toThrow(
      UnauthorizedError,
    );
  });

  it('rejects a token that cannot be verified', async () => {
    const { dependencies } = await createContext();

    await expect(authorizeReferee(dependencies, 'tournament-1', 'forged')).rejects.toThrow(
      UnauthorizedError,
    );
  });

  it('rejects a token issued for another tournament', async () => {
    const { accessTokens, dependencies } = await createContext();
    const { token } = await accessTokens.issue({
      tournamentId: 'tournament-2',
      refereePinVersion: 1,
    });

    await expect(authorizeReferee(dependencies, 'tournament-1', token)).rejects.toThrow(
      UnauthorizedError,
    );
  });

  it('rejects a token issued before the PIN changed', async () => {
    const { store, accessTokens, dependencies } = await createContext();
    const { token } = await accessTokens.issue({
      tournamentId: 'tournament-1',
      refereePinVersion: 1,
    });
    store.bumpPinVersion('tournament-1');

    await expect(authorizeReferee(dependencies, 'tournament-1', token)).rejects.toThrow(
      UnauthorizedError,
    );
  });

  it('rejects a token of a tournament that no longer exists', async () => {
    const { accessTokens, dependencies } = await createContext();
    const { token } = await accessTokens.issue({
      tournamentId: 'tournament-9',
      refereePinVersion: 1,
    });

    await expect(authorizeReferee(dependencies, 'tournament-9', token)).rejects.toThrow(
      UnauthorizedError,
    );
  });
});
