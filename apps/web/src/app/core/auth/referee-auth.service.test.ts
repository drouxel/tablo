import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { RefereeAuthService } from './referee-auth.service';
import { RefereeSessionStore } from './referee-session.store';

const TOURNAMENT_ID = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2b';
const LOGIN_URL = `/api/t/${TOURNAMENT_ID}/admin/login`;

describe('RefereeAuthService', () => {
  let service: RefereeAuthService;
  let backend: HttpTestingController;
  let sessionStore: RefereeSessionStore;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), RefereeAuthService],
    });
    service = TestBed.inject(RefereeAuthService);
    backend = TestBed.inject(HttpTestingController);
    sessionStore = TestBed.inject(RefereeSessionStore);
  });

  it('opens a session with the token received for the PIN', async () => {
    const pendingResult = service.login(TOURNAMENT_ID, '2468');
    const request = backend.expectOne(LOGIN_URL);
    request.flush({ accessToken: 'jwt', expiresAt: '2099-01-01T00:00:00.000Z' });
    const result = await pendingResult;

    expect(request.request.body).toEqual({ pin: '2468' });
    expect(result.isOk).toBe(true);
    expect(sessionStore.session()).toEqual({
      tournamentId: TOURNAMENT_ID,
      accessToken: 'jwt',
      expiresAt: '2099-01-01T00:00:00.000Z',
    });
  });

  it('reports a refused PIN without opening a session', async () => {
    const pendingResult = service.login(TOURNAMENT_ID, '0000');
    backend
      .expectOne(LOGIN_URL)
      .flush({ error: 'INVALID_PIN' }, { status: 401, statusText: 'Unauthorized' });
    const result = await pendingResult;

    expect(result).toEqual({
      isOk: false,
      failure: {
        kind: 'api',
        code: 'INVALID_PIN',
        violations: [],
        body: { error: 'INVALID_PIN' },
      },
    });
    expect(sessionStore.session()).toBeNull();
  });
});
