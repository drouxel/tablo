import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installFakeFetch } from '../api/fake-fetch.test-support';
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
import { BracketApiService } from '../brackets/bracket-api.service';
import { PlayerApiService } from '../players/player-api.service';
import { MatchSheetStore } from './match-sheet.store';
import { RoomApiService } from './room-api.service';

describe('MatchSheetStore', () => {
  let store: MatchSheetStore;
  let state: FakeTournamentApiState;
  let matchIds: string[];
  let playerIds: string[];

  beforeEach(() => {
    sessionStorage.clear();
    state = createFakeTournamentApiState({ tableCount: 3 });
    const started = addFakeStartedBracket(state.roster, {
      setsToWin: 2,
      playerNames: [
        ['Lucas', 'Martin'],
        ['Paul', 'Bernard'],
        ['Hugo', 'Durand'],
      ],
    });
    matchIds = started.matches.map((match) => match.id);
    playerIds = started.players.map((player) => player.id);
    installFakeFetch(createFakeTournamentApi(state));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withFetch(), withInterceptors([adminAuthInterceptor])),
        RoomApiService,
        BracketApiService,
        PlayerApiService,
        MatchSheetStore,
      ],
    });
    TestBed.inject(RefereeSessionStore).start({
      tournamentId: FAKE_TOURNAMENT_ID,
      accessToken: FAKE_ACCESS_TOKEN,
      expiresAt: '2099-01-01T00:00:00.000Z',
    });
    store = TestBed.inject(MatchSheetStore);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('loads the matches of the queue with the rules of their bracket and the players', async () => {
    await store.load(FAKE_TOURNAMENT_ID, [matchIds[0] ?? '']);

    expect(store.status()).toBe('ready');
    expect(store.sources()).toHaveLength(1);
    expect(store.sources()[0]).toMatchObject({
      matchId: matchIds[0],
      setsToWin: 2,
      tableNumber: null,
    });
    expect(store.playersById().get(playerIds[0] ?? '')?.lastName).toBe('Martin');
    expect(store.missingMatchIds()).toEqual([]);
  });

  it('loads the matches in progress with their table when none is requested', async () => {
    const match = (state.roster.matchesByBracketId.values().next().value ?? [])[1];
    Object.assign(match ?? {}, { status: 'EN_COURS', tableNumber: 2, startedAt: state.nowIso });

    await store.load(FAKE_TOURNAMENT_ID, []);

    expect(store.sources().map((source) => source.matchId)).toEqual([matchIds[1]]);
    expect(store.sources()[0]).toMatchObject({ tableNumber: 2, setsToWin: 2 });
  });

  it('reports the requested matches it cannot find', async () => {
    await store.load(FAKE_TOURNAMENT_ID, [matchIds[0] ?? '', 'ghost']);

    expect(store.sources()).toHaveLength(1);
    expect(store.missingMatchIds()).toEqual(['ghost']);
  });

  it('reports a failure when the room cannot be loaded', async () => {
    state.isOffline = true;

    await store.load(FAKE_TOURNAMENT_ID, []);

    expect(store.status()).toBe('error');
  });

  it('prints the sheets with the names of the fallback display when the players cannot be loaded', async () => {
    const roster = state.roster;
    const originalHandler = createFakeTournamentApi(state);
    installFakeFetch((request) =>
      request.path.endsWith('/admin/players') ? { status: 500 } : originalHandler(request),
    );

    await store.load(FAKE_TOURNAMENT_ID, [matchIds[0] ?? '']);

    expect(roster.players).toHaveLength(3);
    expect(store.status()).toBe('ready');
    expect(store.playersById().size).toBe(0);
  });

  it('falls back to the default rules when the bracket cannot be loaded', async () => {
    const originalHandler = createFakeTournamentApi(state);
    installFakeFetch((request) =>
      /\/admin\/brackets\/[^/]+$/.test(request.path) ? { status: 500 } : originalHandler(request),
    );

    await store.load(FAKE_TOURNAMENT_ID, [matchIds[0] ?? '']);

    expect(store.sources()[0]?.setsToWin).toBe(3);
  });
});
