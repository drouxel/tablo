import { provideHttpClient, withFetch } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { buildLiveViewPath, type LiveView } from '@tablo/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type FakeApiRequest, installFakeFetch } from '../api/fake-fetch.test-support';
import {
  FAKE_TOURNAMENT_ID,
  FAKE_UNKNOWN_TOURNAMENT_ID,
  type FakeTournamentApiState,
  createFakeTournamentApi,
  createFakeTournamentApiState,
} from '../api/fake-tournament-api.test-support';
import { EVENT_SOURCE_FACTORY } from '../realtime/event-source-factory.token';
import {
  type FakeEventSource,
  createFakeEventSourceFactory,
} from '../realtime/fake-event-source.test-support';
import { RealtimeConnectionService } from '../realtime/realtime-connection.service';
import {
  type FakeLiveState,
  buildFakeLiveMatch,
  buildFakeLiveTable,
  createFakeLiveApi,
  createFakeLiveState,
} from './fake-live-api.test-support';
import { LiveApiService } from './live-api.service';
import { LIVE_REFRESH_DEBOUNCE_MILLISECONDS, LiveStore } from './live.store';

const NETWORK_SETTLE_PASSES = 200;
const SERVER_NOW = '2026-11-28T14:41:00.000Z';
const BOB_DAVID_MATCH_ID = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f4101';
const BOB_VS_DAVID = buildFakeLiveMatch({
  matchId: BOB_DAVID_MATCH_ID,
  tableNumber: 6,
  player1: { id: '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f5101', displayName: 'Bob' },
  player2: { id: '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f5102', displayName: 'David' },
});

describe('LiveStore', () => {
  let store: LiveStore;
  let liveState: FakeLiveState;
  let tournamentState: FakeTournamentApiState;
  let requests: FakeApiRequest[];
  let eventSource: FakeEventSource;

  function liveRequestCount(): number {
    return requests.filter((request) => request.path === buildLiveViewPath(FAKE_TOURNAMENT_ID))
      .length;
  }

  function emitEvent(type: string, data: object): void {
    eventSource.dispatch(type, JSON.stringify(data));
  }

  async function settleNetwork(): Promise<void> {
    for (let pass = 0; pass < NETWORK_SETTLE_PASSES; pass += 1) {
      await new Promise<void>((resolve) => setImmediate(resolve));
    }
  }

  function advanceDebounce(milliseconds = LIVE_REFRESH_DEBOUNCE_MILLISECONDS): void {
    vi.advanceTimersByTime(milliseconds);
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    liveState = createFakeLiveState({ tables: [buildFakeLiveTable(6)], generatedAt: SERVER_NOW });
    tournamentState = createFakeTournamentApiState();
    requests = installFakeFetch(
      createFakeLiveApi(liveState, tournamentState, createFakeTournamentApi(tournamentState)),
    );
    const fakeEventSources = createFakeEventSourceFactory();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withFetch()),
        RealtimeConnectionService,
        LiveApiService,
        LiveStore,
        { provide: EVENT_SOURCE_FACTORY, useValue: fakeEventSources.factory },
      ],
    });
    TestBed.inject(RealtimeConnectionService).connect(FAKE_TOURNAMENT_ID);
    eventSource = fakeEventSources.instances[0] as FakeEventSource;
    eventSource.open();
    store = TestBed.inject(LiveStore);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  describe('loading', () => {
    it('loads the snapshot once when following a tournament', async () => {
      const following = store.follow(FAKE_TOURNAMENT_ID);
      expect(store.status()).toBe('loading');
      await following;

      expect(store.status()).toBe('ready');
      expect(store.view()?.tables).toHaveLength(1);
      await store.follow(FAKE_TOURNAMENT_ID);
      expect(liveRequestCount()).toBe(1);
    });

    it('reports an unknown tournament', async () => {
      await store.follow(FAKE_UNKNOWN_TOURNAMENT_ID);

      expect(store.status()).toBe('not-found');
    });

    it('shows a retryable error while no snapshot was ever loaded', async () => {
      tournamentState.isOffline = true;
      await store.follow(FAKE_TOURNAMENT_ID);

      expect(store.status()).toBe('error');
      expect(store.view()).toBeNull();
      expect(store.failureMessage()).toBe('Impossible de joindre le serveur. Réessayez.');

      tournamentState.isOffline = false;
      await store.retry();

      expect(store.status()).toBe('ready');
      expect(store.view()).not.toBeNull();
    });
  });

  describe('server clock', () => {
    it('measures the offset between the server and this client at each snapshot', async () => {
      liveState.generatedAt = new Date(Date.now() + 7_500).toISOString();
      await store.follow(FAKE_TOURNAMENT_ID);
      expect(store.serverClockOffsetMilliseconds()).toBeGreaterThan(6_500);
      expect(store.serverClockOffsetMilliseconds()).toBeLessThan(8_500);

      liveState.generatedAt = new Date(Date.now() - 60_000).toISOString();
      emitEvent('table-changed', { tableNumber: 6 });
      advanceDebounce();

      await settleNetwork();
      expect(store.serverClockOffsetMilliseconds()).toBeLessThan(-59_000);
    });
  });

  describe('realtime refresh', () => {
    beforeEach(async () => {
      await store.follow(FAKE_TOURNAMENT_ID);
    });

    function matchOnTableSix(): string | undefined {
      return store.view()?.tables[0]?.match?.matchId;
    }

    it.each([
      ['table-changed', { tableNumber: 6 }],
      ['match-changed', { matchId: BOB_DAVID_MATCH_ID }],
      ['bracket-changed', { bracketId: 'bracket-1' }],
    ])('reloads the snapshot on %s', async (eventType, data) => {
      liveState.tables = [buildFakeLiveTable(6, BOB_VS_DAVID)];

      emitEvent(eventType, data);
      advanceDebounce();

      await settleNetwork();
      expect(matchOnTableSix()).toBe(BOB_DAVID_MATCH_ID);
    });

    it('announces a new call without waiting for another event', async () => {
      liveState.tables = [buildFakeLiveTable(6, BOB_VS_DAVID)];

      emitEvent('table-changed', { tableNumber: 6 });
      advanceDebounce();

      await settleNetwork();
      expect(store.announcement()).toBe('Table 6 : Bob contre David');
    });

    it('groups a burst of events into a single request after the debounce delay', async () => {
      liveState.tables = [buildFakeLiveTable(6, BOB_VS_DAVID)];
      emitEvent('table-changed', { tableNumber: 6 });
      emitEvent('match-changed', { matchId: BOB_DAVID_MATCH_ID });
      emitEvent('bracket-changed', { bracketId: 'bracket-1' });
      advanceDebounce(LIVE_REFRESH_DEBOUNCE_MILLISECONDS - 1);
      expect(liveRequestCount()).toBe(1);

      advanceDebounce(1);
      await settleNetwork();
      expect(matchOnTableSix()).toBe(BOB_DAVID_MATCH_ID);

      expect(liveRequestCount()).toBe(2);
    });

    it('runs again once when an event arrives while a request is in flight', async () => {
      const pendingResponses: (() => void)[] = [];
      const view = store.view() as LiveView;
      vi.stubGlobal(
        'fetch',
        () =>
          new Promise<Response>((resolve) =>
            pendingResponses.push(() => resolve(Response.json(view))),
          ),
      );

      emitEvent('table-changed', { tableNumber: 6 });
      advanceDebounce();
      await settleNetwork();
      expect(pendingResponses).toHaveLength(1);
      emitEvent('table-changed', { tableNumber: 6 });
      advanceDebounce();
      expect(pendingResponses).toHaveLength(1);

      pendingResponses[0]?.();
      await settleNetwork();
      expect(pendingResponses).toHaveLength(2);
      pendingResponses[1]?.();
      advanceDebounce(1_000);

      expect(pendingResponses).toHaveLength(2);
    });

    it('keeps the previous view when a refresh fails and recovers on the next event', async () => {
      tournamentState.isOffline = true;
      emitEvent('table-changed', { tableNumber: 6 });
      advanceDebounce();
      await settleNetwork();
      expect(liveRequestCount()).toBe(2);

      expect(store.status()).toBe('ready');
      expect(store.view()?.tables).toHaveLength(1);

      tournamentState.isOffline = false;
      liveState.tables = [buildFakeLiveTable(6, BOB_VS_DAVID)];
      emitEvent('table-changed', { tableNumber: 6 });
      advanceDebounce();

      await settleNetwork();
      expect(matchOnTableSix()).toBe(BOB_DAVID_MATCH_ID);
    });

    it('resynchronizes when the connection comes back', async () => {
      eventSource.failAndKeepRetrying();
      liveState.tables = [buildFakeLiveTable(6, BOB_VS_DAVID)];
      expect(matchOnTableSix()).toBeUndefined();

      eventSource.open();
      advanceDebounce();

      await settleNetwork();
      expect(matchOnTableSix()).toBe(BOB_DAVID_MATCH_ID);
    });
  });
});
