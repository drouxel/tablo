import { TestBed } from '@angular/core/testing';
import {
  type ActivatedRouteSnapshot,
  type GuardResult,
  RedirectCommand,
  type RouterStateSnapshot,
  convertToParamMap,
} from '@angular/router';
import type { Observable } from 'rxjs';
import { describe, expect, it } from 'vitest';
import {
  bracketIdGuard,
  matchIdGuard,
  tableNumberGuard,
  tournamentIdGuard,
} from './route-param.guard';

const VALID_TOURNAMENT_ID = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2b';

function runGuard(
  guard: typeof tournamentIdGuard,
  params: Record<string, string>,
): GuardResult | Promise<GuardResult> | Observable<GuardResult> {
  const route = { paramMap: convertToParamMap(params) } as ActivatedRouteSnapshot;
  const state = {} as RouterStateSnapshot;
  return TestBed.runInInjectionContext(() => guard(route, state));
}

describe('tournamentIdGuard', () => {
  it('lets a valid tournament identifier through', () => {
    expect(runGuard(tournamentIdGuard, { tournamentId: VALID_TOURNAMENT_ID })).toBe(true);
  });

  it('redirects to the not-found page without changing the location', () => {
    const result = runGuard(tournamentIdGuard, { tournamentId: 'tournoi' });

    expect(result).toBeInstanceOf(RedirectCommand);
    expect(result).toMatchObject({ navigationBehaviorOptions: { skipLocationChange: true } });
  });
});

describe('tableNumberGuard', () => {
  it('lets a table number between 1 and 64 through', () => {
    expect(runGuard(tableNumberGuard, { tableNumber: '12' })).toBe(true);
  });

  it('redirects an out-of-range table number', () => {
    expect(runGuard(tableNumberGuard, { tableNumber: '65' })).toBeInstanceOf(RedirectCommand);
  });

  it('redirects when the parameter is missing', () => {
    expect(runGuard(tableNumberGuard, {})).toBeInstanceOf(RedirectCommand);
  });
});

describe('bracketIdGuard', () => {
  it('lets a valid bracket identifier through', () => {
    expect(runGuard(bracketIdGuard, { bracketId: VALID_TOURNAMENT_ID })).toBe(true);
  });

  it('redirects an invalid or missing identifier', () => {
    expect(runGuard(bracketIdGuard, { bracketId: 'tableau' })).toBeInstanceOf(RedirectCommand);
    expect(runGuard(bracketIdGuard, {})).toBeInstanceOf(RedirectCommand);
  });
});

describe('matchIdGuard', () => {
  it('lets a valid match identifier through', () => {
    expect(runGuard(matchIdGuard, { matchId: VALID_TOURNAMENT_ID })).toBe(true);
  });

  it('redirects an invalid or missing identifier', () => {
    expect(runGuard(matchIdGuard, { matchId: 'match' })).toBeInstanceOf(RedirectCommand);
    expect(runGuard(matchIdGuard, {})).toBeInstanceOf(RedirectCommand);
  });
});
