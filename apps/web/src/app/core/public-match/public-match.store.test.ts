import { provideHttpClient, withFetch } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type FakeApiRequest, installFakeFetch } from '../api/fake-fetch.test-support';
import {
  FAKE_TOURNAMENT_ID,
  type FakeTournamentApiState,
  createFakeTournamentApiState,
} from '../api/fake-tournament-api.test-support';
import { EVENT_SOURCE_FACTORY } from '../realtime/event-source-factory.token';
import {
  type FakeEventSource,
  createFakeEventSourceFactory,
} from '../realtime/fake-event-source.test-support';
import { RealtimeConnectionService } from '../realtime/realtime-connection.service';
import {
  FAKE_MATCH_ID,
  FAKE_OTHER_MATCH_ID,
  FAKE_UNKNOWN_MATCH_ID,
  type FakePublicMatchState,
  buildFakePublicMatch,
  createFakePublicMatchApi,
  createFakePublicMatchState,
} from './fake-public-match-api.test-support';
import { PublicMatchApiService } from './public-match-api.service';
import { PublicMatchStore } from './public-match.store';

const VALID_SETS = [
  { player1Points: 11, player2Points: 8 },
  { player1Points: 9, player2Points: 11 },
  { player1Points: 12, player2Points: 10 },
  { player1Points: 11, player2Points: 6 },
];
const INVALID_SETS = [
  { player1Points: 11, player2Points: 8 },
  { player1Points: 9, player2Points: 11 },
  { player1Points: 11, player2Points: 10 },
];
const TABLE_TARGET = { kind: 'table', tournamentId: FAKE_TOURNAMENT_ID, tableNumber: 2 } as const;
const MATCH_TARGET = {
  kind: 'match',
  tournamentId: FAKE_TOURNAMENT_ID,
  matchId: FAKE_MATCH_ID,
} as const;

describe('PublicMatchStore', () => {
  let store: PublicMatchStore;
  let state: FakePublicMatchState;
  let tournamentState: FakeTournamentApiState;
  let requests: FakeApiRequest[];
  let eventSource: FakeEventSource;

  function paths(): string[] {
    return requests.map((request) => request.path.replace(`/api/t/${FAKE_TOURNAMENT_ID}`, ''));
  }

  function emitTableChanged(tableNumber: number): void {
    eventSource.dispatch('table-changed', JSON.stringify({ tableNumber }));
  }

  function emitMatchChanged(matchId: string): void {
    eventSource.dispatch('match-changed', JSON.stringify({ matchId }));
  }

  function replaceMatch(overrides: Parameters<typeof buildFakePublicMatch>[0]): void {
    state.matches = [buildFakePublicMatch(overrides)];
  }

  beforeEach(() => {
    state = createFakePublicMatchState([buildFakePublicMatch()]);
    tournamentState = createFakeTournamentApiState();
    requests = installFakeFetch(createFakePublicMatchApi(state, tournamentState));
    const fakeEventSources = createFakeEventSourceFactory();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withFetch()),
        RealtimeConnectionService,
        PublicMatchApiService,
        PublicMatchStore,
        { provide: EVENT_SOURCE_FACTORY, useValue: fakeEventSources.factory },
      ],
    });
    TestBed.inject(RealtimeConnectionService).connect(FAKE_TOURNAMENT_ID);
    eventSource = fakeEventSources.instances[0] as FakeEventSource;
    store = TestBed.inject(PublicMatchStore);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('following a table', () => {
    it('shows the match in progress on the table', async () => {
      await store.follow(TABLE_TARGET);

      expect(store.status()).toBe('ready');
      expect(store.match()?.matchId).toBe(FAKE_MATCH_ID);
      expect(paths()).toEqual(['/tables/2/active-match']);
    });

    it('is ready without a match while the table is waiting', async () => {
      state.matches = [];

      await store.follow(TABLE_TARGET);

      expect(store.status()).toBe('ready');
      expect(store.match()).toBeNull();
    });

    it('does not reload a target already followed', async () => {
      await store.follow(TABLE_TARGET);
      await store.follow({ ...TABLE_TARGET });

      expect(requests).toHaveLength(1);
    });

    it('reports an unknown table', async () => {
      await store.follow({ ...TABLE_TARGET, tableNumber: 9 });

      expect(store.status()).toBe('not-found');
      expect(store.match()).toBeNull();
    });

    it('reports a technical failure and recovers on retry', async () => {
      tournamentState.isOffline = true;
      await store.follow(TABLE_TARGET);
      expect(store.status()).toBe('error');
      expect(store.failureMessage()).toBe('Impossible de joindre le serveur. Réessayez.');

      tournamentState.isOffline = false;
      await store.retry();

      expect(store.status()).toBe('ready');
    });

    it('switches to another table', async () => {
      await store.follow(TABLE_TARGET);

      await store.follow({ ...TABLE_TARGET, tableNumber: 3 });

      expect(store.match()).toBeNull();
      expect(paths()).toEqual(['/tables/2/active-match', '/tables/3/active-match']);
    });

    it('reacts to a match assigned to the table without any reload', async () => {
      state.matches = [];
      await store.follow(TABLE_TARGET);

      replaceMatch({});
      emitTableChanged(2);

      await vi.waitFor(() => expect(store.match()?.status).toBe('EN_COURS'));
      expect(store.status()).toBe('ready');
    });

    it('goes back to waiting once the referee validated and the table is free', async () => {
      replaceMatch({ status: 'A_VALIDER', sets: VALID_SETS });
      await store.follow(TABLE_TARGET);

      state.matches = [];
      emitTableChanged(2);

      await vi.waitFor(() => expect(store.match()).toBeNull());
      expect(store.status()).toBe('ready');
    });

    it('returns to entry when the referee rejects the submitted score', async () => {
      replaceMatch({ status: 'A_VALIDER', sets: VALID_SETS });
      await store.follow(TABLE_TARGET);

      replaceMatch({ status: 'EN_COURS', sets: null });
      emitMatchChanged(FAKE_MATCH_ID);

      await vi.waitFor(() => expect(store.match()?.status).toBe('EN_COURS'));
      expect(store.match()?.sets).toBeNull();
    });

    it('ignores changes of other tables and of other matches', async () => {
      await store.follow(TABLE_TARGET);

      emitTableChanged(3);
      emitMatchChanged(FAKE_OTHER_MATCH_ID);
      await new Promise((resolve) => setTimeout(resolve, 10));

      expect(requests).toHaveLength(1);
    });

    it('reloads after every reconnection of the stream', async () => {
      await store.follow(TABLE_TARGET);
      eventSource.open();

      eventSource.failAndKeepRetrying();
      replaceMatch({ status: 'A_VALIDER', sets: VALID_SETS });
      eventSource.open();

      await vi.waitFor(() => expect(store.match()?.status).toBe('A_VALIDER'));
    });

    it('keeps the screen while a silent reload fails', async () => {
      await store.follow(TABLE_TARGET);

      tournamentState.isOffline = true;
      emitTableChanged(2);
      await vi.waitFor(() => expect(requests).toHaveLength(2));
      await new Promise((resolve) => setTimeout(resolve, 10));

      expect(store.status()).toBe('ready');
      expect(store.match()?.matchId).toBe(FAKE_MATCH_ID);
    });
  });

  describe('following a match', () => {
    it('loads the match by identifier', async () => {
      await store.follow(MATCH_TARGET);

      expect(store.match()?.bracketName).toBe('Tableau A');
      expect(paths()).toEqual([`/matches/${FAKE_MATCH_ID}`]);
    });

    it('reports an unknown match', async () => {
      await store.follow({ ...MATCH_TARGET, matchId: FAKE_UNKNOWN_MATCH_ID });

      expect(store.status()).toBe('not-found');
    });

    it('reloads on a change of this match only', async () => {
      await store.follow(MATCH_TARGET);

      emitMatchChanged(FAKE_OTHER_MATCH_ID);
      emitTableChanged(2);
      await new Promise((resolve) => setTimeout(resolve, 10));
      expect(requests).toHaveLength(1);

      replaceMatch({ status: 'TERMINE', tableNumber: null, sets: VALID_SETS });
      emitMatchChanged(FAKE_MATCH_ID);

      await vi.waitFor(() => expect(store.match()?.status).toBe('TERMINE'));
    });

    it('reports a table target and a match target as different', async () => {
      await store.follow(TABLE_TARGET);

      await store.follow(MATCH_TARGET);

      expect(paths()).toEqual(['/tables/2/active-match', `/matches/${FAKE_MATCH_ID}`]);
    });
  });

  describe('submitting a score', () => {
    beforeEach(async () => {
      await store.follow(TABLE_TARGET);
    });

    it('sends the sets and shows the submitted match', async () => {
      const isAccepted = await store.submitScore(VALID_SETS);

      expect(isAccepted).toBe(true);
      expect(store.match()?.status).toBe('A_VALIDER');
      expect(store.match()?.sets).toEqual(VALID_SETS);
      expect(store.submitFailure()).toBeNull();
      expect(store.isSubmitting()).toBe(false);
      const submission = requests.at(-1);
      expect(submission?.method).toBe('POST');
      expect(submission?.path).toBe(
        `/api/t/${FAKE_TOURNAMENT_ID}/matches/${FAKE_MATCH_ID}/submit-score`,
      );
      expect(submission?.body).toEqual({ sets: VALID_SETS });
    });

    it('keeps the entry open and exposes the violations of a refused score', async () => {
      const isAccepted = await store.submitScore(INVALID_SETS);

      expect(isAccepted).toBe(false);
      expect(store.match()?.status).toBe('EN_COURS');
      expect(store.submitFailure()).toEqual({
        kind: 'invalid-score',
        violations: [
          { code: 'INVALID_SET', setNumber: 3, setViolation: 'TWO_POINT_LEAD_REQUIRED' },
        ],
      });
    });

    it('reports a disabled score entry', async () => {
      replaceMatch({ isScoreEntryEnabled: false });
      await store.refresh();

      await store.submitScore(VALID_SETS);

      expect(store.submitFailure()).toEqual({ kind: 'entry-disabled' });
    });

    it('reloads the real state when the match was already submitted', async () => {
      replaceMatch({ status: 'A_VALIDER', sets: VALID_SETS });

      const isAccepted = await store.submitScore(VALID_SETS);

      expect(isAccepted).toBe(false);
      expect(store.match()?.status).toBe('A_VALIDER');
      expect(store.submitFailure()).toEqual({ kind: 'state-changed' });
    });

    it('reports a match that no longer exists after reloading', async () => {
      state.matches = [];

      await store.submitScore(VALID_SETS);

      expect(store.submitFailure()).toEqual({ kind: 'not-found' });
      expect(store.match()).toBeNull();
    });

    it.each([
      [{ status: 429, body: { error: 'TOO_MANY_REQUESTS' } }, { kind: 'rate-limited' }],
      [{ status: 0 }, { kind: 'technical', failure: { kind: 'network' } }],
    ] as const)('reports %o', async (response, expectedFailure) => {
      state.forcedSubmitFailure = response;

      await store.submitScore(VALID_SETS);

      expect(store.submitFailure()).toEqual(expectedFailure);
      expect(store.match()?.status).toBe('EN_COURS');
    });

    it('clears the failure when the match changes state', async () => {
      await store.submitScore(INVALID_SETS);
      expect(store.submitFailure()).not.toBeNull();

      replaceMatch({ status: 'A_VALIDER', sets: VALID_SETS });
      emitTableChanged(2);

      await vi.waitFor(() => expect(store.submitFailure()).toBeNull());
    });

    it('refuses a second submission while one is in progress', async () => {
      const firstSubmission = store.submitScore(VALID_SETS);

      const isSecondAccepted = await store.submitScore(VALID_SETS);
      await firstSubmission;

      expect(isSecondAccepted).toBe(false);
      expect(requests.filter((request) => request.method === 'POST')).toHaveLength(1);
    });

    it('does nothing without a match on the table', async () => {
      state.matches = [];
      await store.refresh();

      expect(await store.submitScore(VALID_SETS)).toBe(false);
      expect(requests.filter((request) => request.method === 'POST')).toHaveLength(0);
    });
  });

  it('does nothing before a target is followed', async () => {
    await store.retry();
    await store.refresh();
    emitTableChanged(2);

    expect(requests).toHaveLength(0);
    expect(await store.submitScore(VALID_SETS)).toBe(false);
  });
});
