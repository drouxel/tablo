import { provideHttpClient, withFetch } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import type { BracketConfigurationRequest } from '@tablo/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type FakeApiRequest, installFakeFetch } from '../api/fake-fetch.test-support';
import {
  type FakeRosterState,
  addFakeBracket,
  addFakePlayer,
  createFakeRosterState,
  handleFakeRosterRequest,
} from '../api/fake-roster-api.test-support';
import { BracketApiService } from './bracket-api.service';
import { BracketListStore } from './bracket-list.store';

const TOURNAMENT_ID = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2b';
const REQUEST: BracketConfigurationRequest = {
  name: 'Seniors M',
  format: 'TABLEAU_DIRECT',
  setsToWin: 3,
  pointsPerSet: 11,
  exclusiveGroup: null,
  poolPhase: null,
};

describe('BracketListStore', () => {
  let store: BracketListStore;
  let roster: FakeRosterState;
  let requests: FakeApiRequest[];
  let isOffline: boolean;

  beforeEach(() => {
    isOffline = false;
    roster = createFakeRosterState();
    requests = installFakeFetch((request) =>
      isOffline
        ? { status: 0 }
        : (handleFakeRosterRequest(roster, request) ?? { status: 404, body: { error: 'X' } }),
    );
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withFetch()), BracketApiService, BracketListStore],
    });
    store = TestBed.inject(BracketListStore);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('loads the brackets once with their registered player count', async () => {
    const bracket = addFakeBracket(roster, { name: 'Dames' });
    addFakePlayer(roster, { bracketIds: [bracket.id] });

    await store.load(TOURNAMENT_ID);
    await store.load(TOURNAMENT_ID);

    expect(store.status()).toBe('ready');
    expect(store.brackets()[0]?.registeredPlayerCount).toBe(1);
    expect(store.bracketNamesById().get(bracket.id)).toBe('Dames');
    expect(store.bracketsById().get(bracket.id)?.name).toBe('Dames');
    expect(requests).toHaveLength(1);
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
  });

  it('refreshes the counts without clearing the list', async () => {
    const bracket = addFakeBracket(roster);
    await store.load(TOURNAMENT_ID);
    addFakePlayer(roster, { bracketIds: [bracket.id] });

    await store.refresh();
    isOffline = true;
    await store.refresh();

    expect(store.brackets()[0]?.registeredPlayerCount).toBe(1);
    expect(store.status()).toBe('ready');
  });

  it('refuses every action before a tournament is loaded', async () => {
    expect(await store.create(REQUEST)).toEqual({ isOk: false, failure: { kind: 'unexpected' } });
  });

  it('creates, updates and removes a bracket', async () => {
    await store.load(TOURNAMENT_ID);

    const created = await store.create(REQUEST);
    const bracketId = created.isOk ? created.value.id : '';
    expect(store.brackets().map((bracket) => bracket.name)).toEqual(['Seniors M']);

    await store.update(bracketId, { ...REQUEST, name: 'Seniors Messieurs' });
    expect(store.brackets().map((bracket) => bracket.name)).toEqual(['Seniors Messieurs']);

    const removed = await store.remove(bracketId);
    expect(removed).toEqual({ isOk: true, value: null });
    expect(store.brackets()).toEqual([]);
  });

  it('refuses a name already used', async () => {
    await store.load(TOURNAMENT_ID);
    await store.create(REQUEST);

    const result = await store.create({ ...REQUEST, name: 'seniors m' });

    expect(result).toMatchObject({ isOk: false, failure: { code: 'BRACKET_NAME_ALREADY_USED' } });
    expect(store.brackets()).toHaveLength(1);
  });

  it('reports the violations of an invalid configuration', async () => {
    await store.load(TOURNAMENT_ID);

    const result = await store.create({ ...REQUEST, name: ' ', setsToWin: 9 });

    expect(result).toMatchObject({
      isOk: false,
      failure: {
        code: 'INVALID_BRACKET_CONFIGURATION',
        violations: ['NAME_REQUIRED', 'SETS_TO_WIN_INVALID'],
      },
    });
  });

  it('replaces a bracket with its up to date version', async () => {
    const bracket = addFakeBracket(roster);
    await store.load(TOURNAMENT_ID);

    store.replace({ ...store.brackets()[0]!, status: 'ACTIF', id: bracket.id });

    expect(store.brackets()[0]?.status).toBe('ACTIF');
  });
});
