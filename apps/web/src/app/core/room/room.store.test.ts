import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Subject } from 'rxjs';
import { type FakeApiRequest, installFakeFetch } from '../api/fake-fetch.test-support';
import { addFakeStartedBracket } from '../api/fake-room-api.test-support';
import {
  FAKE_ACCESS_TOKEN,
  FAKE_TOURNAMENT_ID,
  type FakeTournamentApiState,
  createFakeTournamentApi,
  createFakeTournamentApiState,
} from '../api/fake-tournament-api.test-support';
import { adminAuthInterceptor } from '../auth/admin-auth.interceptor';
import { RefereeSessionStore } from '../auth/referee-session.store';
import type { AdminStreamEvent } from '../realtime/admin-event.helper';
import { AdminEventStreamService } from '../realtime/admin-event-stream.service';
import { RoomApiService } from './room-api.service';
import { ROOM_REFRESH_DEBOUNCE_MILLISECONDS, RoomStore } from './room.store';

const OTHER_TOURNAMENT_ID = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2c';
const SET_WIN_11_7 = { player1Points: 11, player2Points: 7 };
const WINNING_SETS = [SET_WIN_11_7, SET_WIN_11_7, SET_WIN_11_7];

describe('RoomStore', () => {
  let store: RoomStore;
  let state: FakeTournamentApiState;
  let requests: FakeApiRequest[];
  let events: Subject<AdminStreamEvent>;
  let reconnected: Subject<void>;
  let matchIds: string[];
  let playerIds: string[];

  function roomRequestCount(): number {
    return requests.filter((request) => request.path.endsWith('/admin/room')).length;
  }

  beforeEach(async () => {
    sessionStorage.clear();
    state = createFakeTournamentApiState({ tableCount: 3, nowIso: '2026-11-28T14:41:00.000Z' });
    const started = addFakeStartedBracket(state.roster, {
      playerNames: [
        ['Lucas', 'Martin'],
        ['Paul', 'Bernard'],
        ['Hugo', 'Durand'],
      ],
    });
    matchIds = started.matches.map((match) => match.id);
    playerIds = started.players.map((player) => player.id);
    requests = installFakeFetch(createFakeTournamentApi(state));
    events = new Subject();
    reconnected = new Subject();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withFetch(), withInterceptors([adminAuthInterceptor])),
        RoomApiService,
        RoomStore,
        {
          provide: AdminEventStreamService,
          useValue: { events$: events.asObservable(), reconnected$: reconnected.asObservable() },
        },
      ],
    });
    TestBed.inject(RefereeSessionStore).start({
      tournamentId: FAKE_TOURNAMENT_ID,
      accessToken: FAKE_ACCESS_TOKEN,
      expiresAt: '2099-01-01T00:00:00.000Z',
    });
    store = TestBed.inject(RoomStore);
    await store.connect(FAKE_TOURNAMENT_ID);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('loading', () => {
    it('loads the room and exposes its parts', () => {
      expect(store.status()).toBe('ready');
      expect(store.tables().map((table) => table.status)).toEqual(['LIBRE', 'LIBRE', 'LIBRE']);
      expect(store.queue()).toHaveLength(3);
      expect(store.pendingValidation()).toEqual([]);
      expect(store.recentResults()).toEqual([]);
      expect(store.playedMatchCount()).toBe(0);
      expect(store.totalMatchCount()).toBe(3);
      expect(store.occupiedTableCount()).toBe(0);
      expect(store.freeTableNumbers()).toEqual([1, 2, 3]);
      expect(store.lastLoadedAt()).toBeInstanceOf(Date);
      expect(store.revision()).toBe(1);
      expect(store.playerNames().get(playerIds[0] ?? '')).toBe('Lucas Martin');
    });

    it('does not reload the tournament already followed', async () => {
      await store.connect(FAKE_TOURNAMENT_ID);

      expect(roomRequestCount()).toBe(1);
    });

    it('starts over for another tournament', async () => {
      await store.connect(OTHER_TOURNAMENT_ID);

      expect(store.status()).toBe('error');
      expect(store.room()).toBeNull();
      expect(store.tables()).toEqual([]);
      expect(store.playerNames().size).toBe(0);
    });

    it('reports a failure and loads again on retry', async () => {
      state.isOffline = true;
      await store.connect(OTHER_TOURNAMENT_ID);
      expect(store.status()).toBe('error');
      expect(store.failureMessage()).toBe('Impossible de joindre le serveur. Réessayez.');

      state.isOffline = false;
      await store.retry();
      expect(store.status()).toBe('error');
    });

    it('keeps the previous room when a refresh fails', async () => {
      state.isOffline = true;
      await store.refresh();

      expect(store.status()).toBe('ready');
      expect(store.queue()).toHaveLength(3);
    });

    it('does nothing before any tournament is followed', async () => {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          provideHttpClient(withFetch()),
          RoomApiService,
          RoomStore,
          {
            provide: AdminEventStreamService,
            useValue: { events$: new Subject(), reconnected$: new Subject() },
          },
        ],
      });
      const idleStore = TestBed.inject(RoomStore);

      await idleStore.refresh();

      expect(idleStore.status()).toBe('idle');
      expect(await idleStore.assign('m', 1)).toEqual({
        isOk: false,
        failure: { kind: 'unexpected' },
      });
    });

    it('queues a second refresh requested while one is running', async () => {
      const before = roomRequestCount();

      await Promise.all([store.refresh(), store.refresh(), store.refresh()]);

      expect(roomRequestCount() - before).toBe(2);
    });
  });

  describe('realtime events', () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    async function fireDebounce(): Promise<void> {
      const revisionBefore = store.revision();
      vi.advanceTimersByTime(ROOM_REFRESH_DEBOUNCE_MILLISECONDS);
      await vi.waitFor(() => expect(store.revision()).toBeGreaterThan(revisionBefore));
    }

    it('reloads once the debounce delay has passed after a room change', async () => {
      events.next({ type: 'room-changed' });
      expect(roomRequestCount()).toBe(1);

      await fireDebounce();

      expect(roomRequestCount()).toBe(2);
    });

    it('reloads after a submitted score', async () => {
      events.next({ type: 'score-submitted', matchId: 'm', tableNumber: 2 });

      await fireDebounce();

      expect(roomRequestCount()).toBe(2);
    });

    it('reloads after a reconnection', async () => {
      reconnected.next();

      await fireDebounce();

      expect(roomRequestCount()).toBe(2);
    });

    it('groups a burst of events into a single reload', async () => {
      events.next({ type: 'room-changed' });
      events.next({ type: 'room-changed' });
      events.next({ type: 'score-submitted', matchId: 'm', tableNumber: 2 });

      await fireDebounce();
      vi.advanceTimersByTime(ROOM_REFRESH_DEBOUNCE_MILLISECONDS * 2);

      expect(roomRequestCount()).toBe(2);
    });

    it('ignores heartbeats and public events', () => {
      events.next({ type: 'heartbeat' });
      events.next({ type: 'table-changed', tableNumber: 1 });
      events.next({ type: 'match-changed', matchId: 'm' });

      vi.advanceTimersByTime(ROOM_REFRESH_DEBOUNCE_MILLISECONDS * 2);

      expect(roomRequestCount()).toBe(1);
    });

    it('stops reloading once destroyed', () => {
      events.next({ type: 'room-changed' });
      TestBed.resetTestingModule();

      vi.advanceTimersByTime(ROOM_REFRESH_DEBOUNCE_MILLISECONDS * 2);

      expect(roomRequestCount()).toBe(1);
    });
  });

  describe('commands', () => {
    it('assigns a match to a table and reloads the room', async () => {
      const result = await store.assign(matchIds[0] ?? '', 2);

      expect(result).toMatchObject({ isOk: true, value: { status: 'EN_COURS', tableNumber: 2 } });
      expect(store.tables()[1]?.match?.matchId).toBe(matchIds[0]);
      expect(store.occupiedTableCount()).toBe(1);
      expect(store.freeTableNumbers()).toEqual([1, 3]);
      expect(store.queue().map((entry) => entry.matchId)).not.toContain(matchIds[0]);
      expect(roomRequestCount()).toBe(2);
    });

    it('refuses an occupied table and reloads the room', async () => {
      await store.assign(matchIds[0] ?? '', 1);

      const result = await store.assign(matchIds[2] ?? '', 1);

      expect(result).toMatchObject({ isOk: false, failure: { code: 'TABLE_NOT_FREE' } });
      expect(roomRequestCount()).toBe(3);
      expect(!result.isOk && store.describeFailure(result.failure)).toBe(
        "Cette table n'est plus libre. La salle est actualisée.",
      );
    });

    it('locks a match whose player is already on a table and names him', async () => {
      await store.assign(matchIds[0] ?? '', 1);
      const lockedEntry = store.queue().find((entry) => entry.matchId === matchIds[1]);
      expect(lockedEntry?.busyPlayers).toEqual([{ playerId: playerIds[0], tableNumber: 1 }]);

      const result = await store.assign(matchIds[1] ?? '', 2);

      expect(result).toMatchObject({ isOk: false, failure: { code: 'PLAYER_BUSY' } });
      expect(!result.isOk && store.describeFailure(result.failure)).toBe(
        'Lucas Martin est déjà sur la table T01. La salle est actualisée.',
      );
    });

    it('cancels a call, putting the match back in the queue', async () => {
      await store.assign(matchIds[0] ?? '', 1);

      const result = await store.unassign(matchIds[0] ?? '');

      expect(result).toMatchObject({ isOk: true, value: { status: 'PRET' } });
      expect(store.occupiedTableCount()).toBe(0);
      expect(store.queue()).toHaveLength(3);
    });

    it('moves a live match to another free table', async () => {
      await store.assign(matchIds[0] ?? '', 1);

      await store.move(matchIds[0] ?? '', 3);

      expect(store.tables()[2]?.match?.matchId).toBe(matchIds[0]);
      expect(store.freeTableNumbers()).toEqual([1, 2]);
    });

    it('validates a direct entry then lists it among the recent results', async () => {
      await store.assign(matchIds[0] ?? '', 1);

      const result = await store.validate(matchIds[0] ?? '', WINNING_SETS);

      expect(result).toMatchObject({ isOk: true, value: { status: 'TERMINE' } });
      expect(store.occupiedTableCount()).toBe(0);
      expect(store.playedMatchCount()).toBe(1);
      expect(store.recentResults()[0]?.matchId).toBe(matchIds[0]);
      expect(store.findMatch(matchIds[0] ?? '')?.winnerId).toBe(playerIds[0]);
    });

    it('does not reload after a refused score', async () => {
      await store.assign(matchIds[0] ?? '', 1);
      const before = roomRequestCount();

      const result = await store.validate(matchIds[0] ?? '', [SET_WIN_11_7]);

      expect(result).toMatchObject({
        isOk: false,
        failure: { code: 'INVALID_MATCH_SCORE', violations: ['MATCH_NOT_FINISHED'] },
      });
      expect(roomRequestCount()).toBe(before);
    });

    it('rejects a submitted score and validates a submitted score as is', async () => {
      const [firstId = '', secondId = ''] = matchIds;
      await store.assign(firstId, 1);
      const roster = state.roster.matchesByBracketId.values().next().value ?? [];
      const submitted = roster.find((match) => match.id === firstId);
      Object.assign(submitted ?? {}, {
        status: 'A_VALIDER',
        sets: WINNING_SETS,
        submittedAt: '2026-11-28T14:50:00.000Z',
      });
      await store.refresh();
      expect(store.pendingValidation().map((match) => match.matchId)).toEqual([firstId]);

      const rejected = await store.rejectScore(firstId);
      expect(rejected).toMatchObject({ isOk: true, value: { status: 'EN_COURS', sets: null } });
      Object.assign(submitted ?? {}, { status: 'A_VALIDER', sets: WINNING_SETS });
      const validated = await store.validate(firstId, null);

      expect(validated).toMatchObject({ isOk: true, value: { status: 'TERMINE' } });
      expect(store.findMatch(secondId)).toBeNull();
    });

    it('corrects a played match and refuses to correct a forfeit', async () => {
      const [firstId = '', secondId = ''] = matchIds;
      await store.assign(firstId, 1);
      await store.validate(firstId, WINNING_SETS);

      const corrected = await store.correct(firstId, [
        { player1Points: 5, player2Points: 11 },
        { player1Points: 6, player2Points: 11 },
        { player1Points: 7, player2Points: 11 },
      ]);
      await store.forfeit(secondId, playerIds[1] ?? '');
      const refused = await store.correct(secondId, WINNING_SETS);

      expect(corrected).toMatchObject({ isOk: true, value: { winnerId: playerIds[1] } });
      expect(refused).toMatchObject({ isOk: false, failure: { code: 'INVALID_MATCH_STATE' } });
    });

    it('declares a forfeit, freeing the table', async () => {
      await store.assign(matchIds[0] ?? '', 1);

      const result = await store.forfeit(matchIds[0] ?? '', playerIds[0] ?? '');

      expect(result).toMatchObject({
        isOk: true,
        value: { status: 'TERMINE', forfeitedPlayerId: playerIds[0], winnerId: playerIds[1] },
      });
      expect(store.occupiedTableCount()).toBe(0);
    });

    it('reports a command as running while it is pending', async () => {
      const pending = store.assign(matchIds[0] ?? '', 1);

      expect(store.isBusy()).toBe(true);
      await pending;
      expect(store.isBusy()).toBe(false);
    });

    it('reports a network failure without reloading', async () => {
      state.isOffline = true;

      const result = await store.assign(matchIds[0] ?? '', 1);

      expect(result).toEqual({ isOk: false, failure: { kind: 'network' } });
      expect(roomRequestCount()).toBe(1);
    });
  });

  describe('arrivals', () => {
    it('flags the matches that arrived to be validated since the last load', async () => {
      expect(store.newPendingMatchIds().size).toBe(0);
      await store.assign(matchIds[0] ?? '', 1);
      const match = (state.roster.matchesByBracketId.values().next().value ?? []).find(
        (candidate) => candidate.id === matchIds[0],
      );
      Object.assign(match ?? {}, {
        status: 'A_VALIDER',
        sets: WINNING_SETS,
        submittedAt: '2026-11-28T14:50:00.000Z',
      });

      await store.refresh();
      expect([...store.newPendingMatchIds()]).toEqual([matchIds[0]]);

      await store.refresh();
      expect(store.newPendingMatchIds().size).toBe(0);
    });
  });
});
