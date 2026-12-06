import { provideHttpClient, withFetch } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import type { Pool } from '@tablo/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type FakeApiRequest, installFakeFetch } from '../api/fake-fetch.test-support';
import {
  type FakeRosterState,
  addFakeBracket,
  addFakePlayer,
  buildFakeEntityId,
  createFakeRosterState,
  handleFakeRosterRequest,
} from '../api/fake-roster-api.test-support';
import { BracketApiService } from './bracket-api.service';
import { BracketDetailStore } from './bracket-detail.store';
import { BracketListStore } from './bracket-list.store';

const TOURNAMENT_ID = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2b';

describe('BracketDetailStore', () => {
  let store: BracketDetailStore;
  let bracketList: BracketListStore;
  let roster: FakeRosterState;
  let requests: FakeApiRequest[];
  let isOffline: boolean;
  let bracketId: string;

  function currentPools(): readonly Pool[] {
    return store.detail()?.pools ?? [];
  }

  function firstPlayerOf(pool: Pool | undefined): string {
    return pool?.playerIds[0] ?? '';
  }

  beforeEach(async () => {
    isOffline = false;
    roster = createFakeRosterState();
    bracketId = addFakeBracket(roster).id;
    for (let index = 0; index < 6; index += 1) {
      addFakePlayer(roster, { lastName: `Joueur${index}`, bracketIds: [bracketId] });
    }
    requests = installFakeFetch((request) =>
      isOffline
        ? { status: 0 }
        : (handleFakeRosterRequest(roster, request) ?? { status: 404, body: { error: 'X' } }),
    );
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withFetch()),
        BracketApiService,
        BracketListStore,
        BracketDetailStore,
      ],
    });
    store = TestBed.inject(BracketDetailStore);
    bracketList = TestBed.inject(BracketListStore);
    await bracketList.load(TOURNAMENT_ID);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('loads the bracket once', async () => {
    await store.load(TOURNAMENT_ID, bracketId);
    await store.load(TOURNAMENT_ID, bracketId);

    expect(store.status()).toBe('ready');
    expect(store.detail()?.bracket.registeredPlayerCount).toBe(6);
    expect(requests.filter((request) => request.path.endsWith(bracketId))).toHaveLength(1);
  });

  it('reports an unknown bracket', async () => {
    await store.load(TOURNAMENT_ID, buildFakeEntityId(999));

    expect(store.status()).toBe('not-found');
  });

  it('reports a technical error then loads again on retry', async () => {
    isOffline = true;
    await store.load(TOURNAMENT_ID, bracketId);
    expect(store.status()).toBe('error');
    expect(store.failureMessage()).toBe('Impossible de joindre le serveur. Réessayez.');

    isOffline = false;
    await store.retry();

    expect(store.status()).toBe('ready');
  });

  it('does nothing on retry before any load and refuses actions', async () => {
    await store.retry();

    expect(store.status()).toBe('idle');
    expect(await store.generatePools()).toEqual({ isOk: false, failure: { kind: 'unexpected' } });
  });

  it('refreshes the loaded bracket without clearing it', async () => {
    await store.load(TOURNAMENT_ID, bracketId);
    await store.generatePools();
    const matchCount = store.detail()?.matches.length ?? 0;
    const firstMatch = roster.matchesByBracketId.get(bracketId)?.[0];
    if (firstMatch !== undefined) {
      firstMatch.status = 'EN_COURS';
      firstMatch.tableNumber = 2;
    }

    const refreshing = store.refresh();
    expect(store.detail()).not.toBeNull();
    await refreshing;

    expect(store.detail()?.matches).toHaveLength(matchCount);
    expect(store.detail()?.matches[0]).toMatchObject({ status: 'EN_COURS', tableNumber: 2 });
  });

  it('keeps the previous detail when a refresh fails and skips it before the first load', async () => {
    const requestCountBeforeRefresh = requests.length;
    await store.refresh();
    expect(requests).toHaveLength(requestCountBeforeRefresh);
    await store.load(TOURNAMENT_ID, bracketId);
    const loadedDetail = store.detail();

    isOffline = true;
    await store.refresh();

    expect(store.detail()).toBe(loadedDetail);
    expect(store.status()).toBe('ready');
  });

  it('generates the pools and keeps the response as the new state', async () => {
    await store.load(TOURNAMENT_ID, bracketId);

    const result = await store.generatePools();

    expect(result.isOk).toBe(true);
    expect(store.detail()?.pools).toHaveLength(2);
    expect(store.detail()?.matches.length).toBeGreaterThan(0);
  });

  it('explains why the pools cannot be generated', async () => {
    roster.players = roster.players.slice(0, 2);
    await store.load(TOURNAMENT_ID, bracketId);

    const result = await store.generatePools();

    expect(result).toMatchObject({
      isOk: false,
      failure: { code: 'POOLS_NOT_GENERATABLE', violations: ['NOT_ENOUGH_PLAYERS'] },
    });
    expect(store.detail()?.pools).toEqual([]);
  });

  async function generatePoolsAndPickPlayer(): Promise<{ playerId: string; targetPoolId: string }> {
    await store.load(TOURNAMENT_ID, bracketId);
    await store.generatePools();
    const [source, target] = currentPools();
    return { playerId: firstPlayerOf(source), targetPoolId: target?.id ?? '' };
  }

  it('moves a player to another pool', async () => {
    const { playerId, targetPoolId } = await generatePoolsAndPickPlayer();

    const moved = await store.movePlayer(playerId, targetPoolId);

    expect(moved.isOk).toBe(true);
    expect(currentPools()[1]?.playerIds).toContain(playerId);
    expect(currentPools()[0]?.playerIds).toHaveLength(2);
  });

  it('refuses to move a player out of a pool of two', async () => {
    const { playerId, targetPoolId } = await generatePoolsAndPickPlayer();
    await store.movePlayer(playerId, targetPoolId);

    const refused = await store.movePlayer(firstPlayerOf(currentPools()[0]), targetPoolId);

    expect(refused).toMatchObject({
      isOk: false,
      failure: { code: 'POOL_MOVE_REJECTED', violations: ['SOURCE_POOL_TOO_SMALL'] },
    });
  });

  it('starts the bracket and updates the list', async () => {
    await store.load(TOURNAMENT_ID, bracketId);
    await store.generatePools();

    const result = await store.start();

    expect(result.isOk).toBe(true);
    expect(store.detail()?.bracket.status).toBe('ACTIF');
    expect(bracketList.bracketsById().get(bracketId)?.status).toBe('ACTIF');
  });

  it('refuses to start before the pools exist', async () => {
    await store.load(TOURNAMENT_ID, bracketId);

    const result = await store.start();

    expect(result).toMatchObject({ isOk: false, failure: { code: 'POOLS_NOT_GENERATED' } });
  });
});
