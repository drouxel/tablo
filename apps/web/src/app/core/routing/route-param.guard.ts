import { inject } from '@angular/core';
import { type CanActivateFn, RedirectCommand, Router } from '@angular/router';
import { isEntityIdParam, isTableNumberParam, isTournamentIdParam } from './route-param.validator';

function redirectToNotFound(): RedirectCommand {
  const router = inject(Router);
  return new RedirectCommand(router.parseUrl('/not-found'), { skipLocationChange: true });
}

export const tournamentIdGuard: CanActivateFn = (route) =>
  isTournamentIdParam(route.paramMap.get('tournamentId')) || redirectToNotFound();

export const tableNumberGuard: CanActivateFn = (route) =>
  isTableNumberParam(route.paramMap.get('tableNumber')) || redirectToNotFound();

export const bracketIdGuard: CanActivateFn = (route) =>
  isEntityIdParam(route.paramMap.get('bracketId')) || redirectToNotFound();

export const matchIdGuard: CanActivateFn = (route) =>
  isEntityIdParam(route.paramMap.get('matchId')) || redirectToNotFound();
