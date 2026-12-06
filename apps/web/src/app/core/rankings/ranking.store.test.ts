import { provideHttpClient, withFetch } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type FakeFinalPhaseState,
  buildFakeRanking,
  createFakeFinalPhaseState,
  handleFakeFinalPhaseRequest,
} from '../api/fake-final-phase-api.test-support';
import { installFakeFetch } from '../api/fake-fetch.test-support';
import { buildFakeEntityId } from '../api/fake-roster-api.test-support';
import { RankingApiService } from './ranking-api.service';
import { RankingStore } from './ranking.store';

const TOURNAMENT_ID = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2b';
const FIRST_ID = buildFakeEntityId(1);
const SECOND_ID = buildFakeEntityId(2);

describe('RankingStore', () => {
  let store: RankingStore;
  let state: FakeFinalPhaseState;
  let isOffline: boolean;

  beforeEach(() => {
    isOffline = false;
    state = createFakeFinalPhaseState();
    state.rankings.set(FIRST_ID, buildFakeRanking(FIRST_ID, 'Seniors M'));
    state.rankings.set(SECOND_ID, buildFakeRanking(SECOND_ID, 'Dames'));
    installFakeFetch((request) =>
      isOffline
        ? { status: 0 }
        : (handleFakeFinalPhaseRequest(state, request) ?? { status: 404, body: { error: 'X' } }),
    );
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withFetch()), RankingApiService, RankingStore],
    });
    store = TestBed.inject(RankingStore);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('loads the ranking of one bracket', async () => {
    await store.load(TOURNAMENT_ID, FIRST_ID);

    expect(store.status()).toBe('ready');
    expect(store.rankings().map((ranking) => ranking.bracketName)).toEqual(['Seniors M']);
  });

  it('loads the rankings of the whole tournament', async () => {
    await store.load(TOURNAMENT_ID, null);

    expect(store.rankings().map((ranking) => ranking.bracketName)).toEqual(['Seniors M', 'Dames']);
  });

  it('refreshes silently and keeps the displayed ranking when the refresh fails', async () => {
    await store.load(TOURNAMENT_ID, FIRST_ID);
    state.rankings.set(FIRST_ID, buildFakeRanking(FIRST_ID, 'Seniors M', { isComplete: false }));
    await store.refresh();
    expect(store.rankings()[0]?.isComplete).toBe(false);

    isOffline = true;
    await store.refresh();

    expect(store.status()).toBe('ready');
    expect(store.rankings()).toHaveLength(1);
  });

  it('reports a failed load and retries', async () => {
    isOffline = true;
    await store.load(TOURNAMENT_ID, null);
    expect(store.status()).toBe('error');

    isOffline = false;
    await store.retry();

    expect(store.status()).toBe('ready');
    expect(store.rankings()).toHaveLength(2);
  });
});
