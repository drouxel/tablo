import { TestBed } from '@angular/core/testing';
import {
  type ActivatedRouteSnapshot,
  type GuardResult,
  RedirectCommand,
  type RouterStateSnapshot,
  convertToParamMap,
} from '@angular/router';
import type { Observable } from 'rxjs';
import { beforeEach, describe, expect, it } from 'vitest';
import { refereeSessionGuard } from './referee-session.guard';
import { RefereeSessionStore } from './referee-session.store';

const TOURNAMENT_ID = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2b';
const OTHER_TOURNAMENT_ID = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2c';

function runGuard(
  tournamentId: string,
): GuardResult | Promise<GuardResult> | Observable<GuardResult> {
  const route = { paramMap: convertToParamMap({ tournamentId }) } as ActivatedRouteSnapshot;
  return TestBed.runInInjectionContext(() => refereeSessionGuard(route, {} as RouterStateSnapshot));
}

describe('refereeSessionGuard', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it('lets a referee with a valid session of the tournament through', () => {
    TestBed.inject(RefereeSessionStore).start({
      tournamentId: TOURNAMENT_ID,
      accessToken: 'jwt',
      expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
    });

    expect(runGuard(TOURNAMENT_ID)).toBe(true);
  });

  it('redirects a visitor without session to the login page', () => {
    const result = runGuard(TOURNAMENT_ID);

    expect(result).toBeInstanceOf(RedirectCommand);
    expect(String((result as RedirectCommand).redirectTo)).toBe(`/t/${TOURNAMENT_ID}/admin/login`);
  });

  it('redirects a referee holding the session of another tournament', () => {
    TestBed.inject(RefereeSessionStore).start({
      tournamentId: OTHER_TOURNAMENT_ID,
      accessToken: 'jwt',
      expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
    });

    expect(runGuard(TOURNAMENT_ID)).toBeInstanceOf(RedirectCommand);
  });

  it('redirects an expired session', () => {
    TestBed.inject(RefereeSessionStore).start({
      tournamentId: TOURNAMENT_ID,
      accessToken: 'jwt',
      expiresAt: new Date(Date.now() - 1_000).toISOString(),
    });

    expect(runGuard(TOURNAMENT_ID)).toBeInstanceOf(RedirectCommand);
  });
});
