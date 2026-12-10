import { provideHttpClient, withFetch } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type FakeApiRequest, installFakeFetch } from '../api/fake-fetch.test-support';
import {
  type FakeRosterState,
  addFakeBracket,
  addFakePlayer,
  createFakeRosterState,
  handleFakeRosterRequest,
} from '../api/fake-roster-api.test-support';
import { PlayerApiService } from './player-api.service';
import { PlayerDirectoryStore } from './player-directory.store';

const TOURNAMENT_ID = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2b';
const OTHER_TOURNAMENT_ID = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2c';

describe('PlayerDirectoryStore', () => {
  let store: PlayerDirectoryStore;
  let roster: FakeRosterState;
  let requests: FakeApiRequest[];
  let isOffline: boolean;

  beforeEach(() => {
    isOffline = false;
    roster = createFakeRosterState({ maximumBracketsPerPlayer: 2 });
    requests = installFakeFetch((request) =>
      isOffline
        ? { status: 0 }
        : (handleFakeRosterRequest(roster, request) ?? { status: 404, body: { error: 'X' } }),
    );
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withFetch()), PlayerApiService, PlayerDirectoryStore],
    });
    store = TestBed.inject(PlayerDirectoryStore);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('loads the players once, sorted by name', async () => {
    addFakePlayer(roster, { firstName: 'Théo', lastName: 'Gauthier' });
    addFakePlayer(roster, { firstName: 'Nathan', lastName: 'Colin' });

    await store.load(TOURNAMENT_ID);
    await store.load(TOURNAMENT_ID);

    expect(store.status()).toBe('ready');
    expect(store.players().map((player) => player.lastName)).toEqual(['Colin', 'Gauthier']);
    expect(store.playerCount()).toBe(2);
    expect(store.playersById().size).toBe(2);
    expect(requests.filter((request) => request.method === 'GET')).toHaveLength(1);
  });

  it('reports a technical error then loads again on retry', async () => {
    isOffline = true;
    await store.load(TOURNAMENT_ID);
    expect(store.status()).toBe('error');
    expect(store.failureMessage()).toBe('Impossible de joindre le serveur. Réessayez.');

    isOffline = false;
    await store.retry();

    expect(store.status()).toBe('ready');
  });

  it('does nothing on retry or refresh before any load', async () => {
    await store.retry();
    await store.refresh();

    expect(store.status()).toBe('idle');
    expect(requests).toHaveLength(0);
  });

  it('keeps the list when a silent refresh fails', async () => {
    addFakePlayer(roster);
    await store.load(TOURNAMENT_ID);
    isOffline = true;

    await store.refresh();

    expect(store.status()).toBe('ready');
    expect(store.playerCount()).toBe(1);
  });

  it('clears the list when another tournament is loaded', async () => {
    addFakePlayer(roster);
    await store.load(TOURNAMENT_ID);
    roster.players = [];

    await store.load(OTHER_TOURNAMENT_ID);

    expect(store.playerCount()).toBe(0);
  });

  it('refuses every action before a tournament is loaded', async () => {
    const result = await store.create({ firstName: 'Léa', lastName: 'Fontaine' });

    expect(result).toEqual({ isOk: false, failure: { kind: 'unexpected' } });
  });

  describe('once loaded', () => {
    beforeEach(async () => {
      await store.load(TOURNAMENT_ID);
    });

    it('adds a created player', async () => {
      const result = await store.create({ firstName: 'Léa', lastName: 'Fontaine', rating: 800 });

      expect(result.isOk).toBe(true);
      expect(store.players().map((player) => player.firstName)).toEqual(['Léa']);
    });

    it('keeps the list when the player is refused', async () => {
      const result = await store.create({ firstName: ' ', lastName: 'Fontaine' });

      expect(result).toMatchObject({
        isOk: false,
        failure: { code: 'INVALID_PLAYER', violations: ['FIRST_NAME_REQUIRED'] },
      });
      expect(store.playerCount()).toBe(0);
    });

    it('replaces an updated player', async () => {
      const created = await store.create({ firstName: 'Léa', lastName: 'Fontaine' });
      const playerId = created.isOk ? created.value.id : '';

      await store.update(playerId, { firstName: 'Léa', lastName: 'Fontaine', rating: 1200 });

      expect(store.playersById().get(playerId)?.rating).toBe(1200);
    });

    it('removes a deleted player', async () => {
      const created = await store.create({ firstName: 'Léa', lastName: 'Fontaine' });
      const playerId = created.isOk ? created.value.id : '';

      const result = await store.remove(playerId);

      expect(result).toEqual({ isOk: true, value: null });
      expect(store.playerCount()).toBe(0);
    });

    it('refuses to delete a player of a started bracket', async () => {
      const bracket = addFakeBracket(roster, { status: 'ACTIF' });
      const player = addFakePlayer(roster, { bracketIds: [bracket.id] });
      await store.refresh();

      const result = await store.remove(player.id);

      expect(result).toMatchObject({ isOk: false, failure: { code: 'PLAYER_IN_STARTED_BRACKET' } });
      expect(store.playerCount()).toBe(1);
    });

    it('changes the status and returns the forfeit cascade', async () => {
      roster.forfeitAwardedMatchCount = 3;
      const player = addFakePlayer(roster);
      await store.refresh();

      const result = await store.changeStatus(player.id, 'FORFAIT');

      expect(store.playersById().get(player.id)?.globalStatus).toBe('FORFAIT');
      expect(result.isOk && result.value.forfeitCascade.awardedMatchCount).toBe(3);
    });

    it('registers and unregisters a player', async () => {
      const bracket = addFakeBracket(roster);
      const player = addFakePlayer(roster);
      await store.refresh();

      await store.register(player.id, bracket.id, false);
      expect(store.playersById().get(player.id)?.bracketIds).toEqual([bracket.id]);

      await store.unregister(player.id, bracket.id);
      expect(store.playersById().get(player.id)?.bracketIds).toEqual([]);
    });

    it('sends the force flag only when asked', async () => {
      const bracket = addFakeBracket(roster);
      const player = addFakePlayer(roster);
      await store.refresh();

      await store.register(player.id, bracket.id, false);
      await store.unregister(player.id, bracket.id);
      await store.register(player.id, bracket.id, true);

      const bodies = requests
        .filter((request) => request.path.endsWith('/registrations'))
        .map((request) => request.body);
      expect(bodies).toEqual([
        { bracketId: bracket.id },
        { bracketId: bracket.id, shouldForce: true },
      ]);
    });

    it('reports a policy conflict until it is forced', async () => {
      roster.maximumBracketsPerPlayer = 1;
      const first = addFakeBracket(roster, { name: 'Dames' });
      const second = addFakeBracket(roster, { name: 'Seniors' });
      const player = addFakePlayer(roster, { bracketIds: [first.id] });
      await store.refresh();

      const refused = await store.register(player.id, second.id, false);
      const forced = await store.register(player.id, second.id, true);

      expect(refused).toMatchObject({
        isOk: false,
        failure: { code: 'REGISTRATION_POLICY_CONFLICT' },
      });
      expect(forced.isOk).toBe(true);
      expect(store.playersById().get(player.id)?.bracketIds).toHaveLength(2);
    });

    const ROW = { lineNumber: 7, lastName: 'Martin', firstName: 'Lucas', rating: 12 };

    it('imports structured rows then reloads the list', async () => {
      addFakeBracket(roster, { name: 'Dames' });

      const result = await store.importRows([{ ...ROW, bracketNames: ['Dames'] }], false);

      expect(result).toEqual({
        isOk: true,
        value: { createdPlayerCount: 1, registrationCount: 1 },
      });
      expect(store.players().map((player) => player.lastName)).toEqual(['Martin']);
      const importRequest = requests.find((request) => request.path.endsWith('/import'));
      expect(importRequest?.body).toEqual({
        rows: [{ ...ROW, bracketNames: ['Dames'] }],
      });
    });

    it('reports the file line of a rejected row and keeps the list', async () => {
      const result = await store.importRows([{ ...ROW, bracketNames: ['Inconnu'] }], false);

      expect(result).toMatchObject({ isOk: false, failure: { code: 'PLAYER_IMPORT_REJECTED' } });
      expect(store.playerCount()).toBe(0);
      expect(result.isOk ? null : JSON.stringify(result.failure)).toContain('"lineNumber":7');
    });

    it('forwards the force flag and passes policy conflicts', async () => {
      roster.importPolicyConflictLineNumber = 7;
      const rows = [{ ...ROW, bracketNames: [] }];

      const refused = await store.importRows(rows, false);
      const forced = await store.importRows(rows, true);

      expect(refused).toMatchObject({ isOk: false });
      expect(forced.isOk).toBe(true);
      const importRequests = requests.filter((request) => request.path.endsWith('/import'));
      expect(importRequests.at(-1)?.body).toMatchObject({ shouldForcePolicyConflicts: true });
      expect(importRequests[0]?.body).not.toHaveProperty('shouldForcePolicyConflicts');
    });
  });
});
