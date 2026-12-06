import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { REFEREE_SESSION_STORAGE_KEY, RefereeSessionStore } from './referee-session.store';

const TOURNAMENT_ID = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2b';
const OTHER_TOURNAMENT_ID = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2c';
const NOW = new Date('2026-03-14T10:00:00.000Z');
const FUTURE = '2026-03-14T22:00:00.000Z';
const PAST = '2026-03-14T09:59:59.000Z';

function createSession(expiresAt = FUTURE) {
  return { tournamentId: TOURNAMENT_ID, accessToken: 'jwt-token', expiresAt };
}

describe('RefereeSessionStore', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('starts without session', () => {
    const store = TestBed.inject(RefereeSessionStore);

    expect(store.session()).toBeNull();
    expect(store.isAuthenticatedFor(TOURNAMENT_ID)).toBe(false);
    expect(store.findAccessToken(TOURNAMENT_ID)).toBeNull();
  });

  it('authenticates the tournament of the started session only', () => {
    const store = TestBed.inject(RefereeSessionStore);

    store.start(createSession());

    expect(store.isAuthenticatedFor(TOURNAMENT_ID)).toBe(true);
    expect(store.findAccessToken(TOURNAMENT_ID)).toBe('jwt-token');
    expect(store.isAuthenticatedFor(OTHER_TOURNAMENT_ID)).toBe(false);
  });

  it('persists the session in sessionStorage', () => {
    TestBed.inject(RefereeSessionStore).start(createSession());

    expect(JSON.parse(sessionStorage.getItem(REFEREE_SESSION_STORAGE_KEY) ?? 'null')).toEqual(
      createSession(),
    );
    expect(REFEREE_SESSION_STORAGE_KEY).toBe('tablo.referee-session');
  });

  it('restores a stored session that has not expired', () => {
    sessionStorage.setItem(REFEREE_SESSION_STORAGE_KEY, JSON.stringify(createSession()));

    const store = TestBed.inject(RefereeSessionStore);

    expect(store.isAuthenticatedFor(TOURNAMENT_ID)).toBe(true);
  });

  it('ignores a stored session that has expired', () => {
    sessionStorage.setItem(REFEREE_SESSION_STORAGE_KEY, JSON.stringify(createSession(PAST)));

    expect(TestBed.inject(RefereeSessionStore).session()).toBeNull();
  });

  it.each(['not json', '{"tournamentId":1}', 'null', '"text"'])(
    'ignores the unreadable stored value %s',
    (storedValue) => {
      sessionStorage.setItem(REFEREE_SESSION_STORAGE_KEY, storedValue);

      expect(TestBed.inject(RefereeSessionStore).session()).toBeNull();
    },
  );

  it('clears the session once it has expired', () => {
    const store = TestBed.inject(RefereeSessionStore);
    store.start(createSession());

    vi.setSystemTime(new Date('2026-03-14T22:00:00.000Z'));

    expect(store.isAuthenticatedFor(TOURNAMENT_ID)).toBe(false);
    expect(store.session()).toBeNull();
    expect(sessionStorage.getItem(REFEREE_SESSION_STORAGE_KEY)).toBeNull();
  });

  it('treats an unreadable expiry date as expired', () => {
    const store = TestBed.inject(RefereeSessionStore);
    store.start(createSession('tomorrow'));

    expect(store.isAuthenticatedFor(TOURNAMENT_ID)).toBe(false);
  });

  it('clears the session and its storage', () => {
    const store = TestBed.inject(RefereeSessionStore);
    store.start(createSession());

    store.clear();

    expect(store.session()).toBeNull();
    expect(sessionStorage.getItem(REFEREE_SESSION_STORAGE_KEY)).toBeNull();
  });

  it('keeps working when sessionStorage is unavailable', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied');
    });
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('denied');
    });
    const store = TestBed.inject(RefereeSessionStore);

    store.start(createSession());
    expect(store.isAuthenticatedFor(TOURNAMENT_ID)).toBe(true);
    store.clear();

    expect(store.isAuthenticatedFor(TOURNAMENT_ID)).toBe(false);
  });
});
