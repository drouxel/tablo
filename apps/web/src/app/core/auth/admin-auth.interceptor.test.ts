import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { adminAuthInterceptor } from './admin-auth.interceptor';
import { RefereeSessionStore } from './referee-session.store';

const TOURNAMENT_ID = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2b';
const ADMIN_URL = `/api/t/${TOURNAMENT_ID}/admin/tournament`;

describe('adminAuthInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let sessionStore: RefereeSessionStore;
  let navigate: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    sessionStorage.clear();
    navigate = vi.fn().mockResolvedValue(true);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([adminAuthInterceptor])),
        provideHttpClientTesting(),
        { provide: Router, useValue: { navigate } },
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    sessionStore = TestBed.inject(RefereeSessionStore);
    sessionStore.start({
      tournamentId: TOURNAMENT_ID,
      accessToken: 'jwt-token',
      expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
    });
  });

  it('adds the bearer token to admin requests', () => {
    http.get(ADMIN_URL).subscribe();

    const request = backend.expectOne(ADMIN_URL);
    expect(request.request.headers.get('Authorization')).toBe('Bearer jwt-token');
    request.flush({});
  });

  it.each([
    ['public tournament info', `/api/t/${TOURNAMENT_ID}`],
    ['login', `/api/t/${TOURNAMENT_ID}/admin/login`],
    ['instance info', '/api/instance'],
  ])('leaves the %s request without credentials', (_label, url) => {
    http.get(url).subscribe();

    const request = backend.expectOne(url);
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush({});
  });

  it('does not send the token of another tournament', () => {
    const otherUrl = '/api/t/0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2c/admin/tournament';

    http.get(otherUrl).subscribe({ error: () => undefined });

    const request = backend.expectOne(otherUrl);
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush({}, { status: 401, statusText: 'Unauthorized' });
  });

  it('clears the session and goes to the login page when the token is refused', () => {
    let hasFailed = false;
    http.get(ADMIN_URL).subscribe({ error: () => (hasFailed = true) });

    backend.expectOne(ADMIN_URL).flush({ error: 'UNAUTHORIZED' }, { status: 401, statusText: 'x' });

    expect(hasFailed).toBe(true);
    expect(sessionStore.session()).toBeNull();
    expect(navigate).toHaveBeenCalledWith(['/t', TOURNAMENT_ID, 'admin', 'login']);
  });

  it('keeps the session on other admin errors', () => {
    http.get(ADMIN_URL).subscribe({ error: () => undefined });

    backend.expectOne(ADMIN_URL).flush({ error: 'X' }, { status: 500, statusText: 'x' });

    expect(sessionStore.isAuthenticatedFor(TOURNAMENT_ID)).toBe(true);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('leaves a refused login attempt to the caller', () => {
    const loginUrl = `/api/t/${TOURNAMENT_ID}/admin/login`;
    http.post(loginUrl, { pin: '0000' }).subscribe({ error: () => undefined });

    backend.expectOne(loginUrl).flush({ error: 'INVALID_PIN' }, { status: 401, statusText: 'x' });

    expect(sessionStore.isAuthenticatedFor(TOURNAMENT_ID)).toBe(true);
    expect(navigate).not.toHaveBeenCalled();
  });
});
