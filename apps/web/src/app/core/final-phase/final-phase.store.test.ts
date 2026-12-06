import { provideHttpClient, withFetch } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type FakeFinalPhaseState,
  buildFakeFinalPhase,
  createFakeFinalPhaseState,
  handleFakeFinalPhaseRequest,
} from '../api/fake-final-phase-api.test-support';
import { installFakeFetch } from '../api/fake-fetch.test-support';
import { buildFakeEntityId } from '../api/fake-roster-api.test-support';
import { FinalPhaseApiService } from './final-phase-api.service';
import { FinalPhaseStore } from './final-phase.store';

const TOURNAMENT_ID = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2b';
const BRACKET_ID = buildFakeEntityId(1);
const POOL_ID = buildFakeEntityId(2);

describe('FinalPhaseStore', () => {
  let store: FinalPhaseStore;
  let state: FakeFinalPhaseState;
  let isOffline: boolean;

  beforeEach(() => {
    isOffline = false;
    state = createFakeFinalPhaseState();
    state.phases.set(BRACKET_ID, buildFakeFinalPhase({ canGenerate: true }));
    state.generatedPhases.set(BRACKET_ID, buildFakeFinalPhase({ isGenerated: true }));
    installFakeFetch((request) =>
      isOffline
        ? { status: 0 }
        : (handleFakeFinalPhaseRequest(state, request) ?? { status: 404, body: { error: 'X' } }),
    );
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withFetch()), FinalPhaseApiService, FinalPhaseStore],
    });
    store = TestBed.inject(FinalPhaseStore);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('loads the final phase once', async () => {
    await store.load(TOURNAMENT_ID, BRACKET_ID);
    await store.load(TOURNAMENT_ID, BRACKET_ID);

    expect(store.status()).toBe('ready');
    expect(store.phase()?.canGenerate).toBe(true);
  });

  it('reports a failed load and loads again on retry', async () => {
    isOffline = true;
    await store.load(TOURNAMENT_ID, BRACKET_ID);
    expect(store.status()).toBe('error');
    expect(store.failureMessage()).toContain('joindre le serveur');

    isOffline = false;
    await store.retry();

    expect(store.status()).toBe('ready');
  });

  it('keeps the screen while refreshing silently and ignores a failed refresh', async () => {
    await store.load(TOURNAMENT_ID, BRACKET_ID);
    state.phases.set(BRACKET_ID, buildFakeFinalPhase({ canGenerate: false }));
    await store.refresh();
    expect(store.phase()?.canGenerate).toBe(false);

    isOffline = true;
    await store.refresh();

    expect(store.status()).toBe('ready');
    expect(store.phase()?.canGenerate).toBe(false);
  });

  it('generates and resets the final phase', async () => {
    await store.load(TOURNAMENT_ID, BRACKET_ID);

    const generated = await store.generate();
    expect(generated.isOk).toBe(true);
    expect(store.phase()?.isGenerated).toBe(true);

    await store.reset();
    expect(store.phase()?.isGenerated).toBe(false);
  });

  it('returns the typed failure of a refused generation without changing the phase', async () => {
    await store.load(TOURNAMENT_ID, BRACKET_ID);
    state.generateRefusal = { status: 409, body: { error: 'FINAL_PHASE_ALREADY_GENERATED' } };

    const result = await store.generate();

    expect(result).toMatchObject({
      isOk: false,
      failure: { kind: 'api', code: 'FINAL_PHASE_ALREADY_GENERATED' },
    });
    expect(store.phase()?.isGenerated).toBe(false);
  });

  it('sends the tie order of a pool', async () => {
    await store.load(TOURNAMENT_ID, BRACKET_ID);

    await store.setTieOrder(POOL_ID, [buildFakeEntityId(3), buildFakeEntityId(4)]);

    expect(state.tieOrderRequests).toEqual([
      { poolId: POOL_ID, playerIds: [buildFakeEntityId(3), buildFakeEntityId(4)] },
    ]);
  });

  it('refuses an action before any bracket is loaded', async () => {
    expect(await store.generate()).toEqual({ isOk: false, failure: { kind: 'unexpected' } });
  });
});
