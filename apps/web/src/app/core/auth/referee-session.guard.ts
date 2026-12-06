import { inject } from '@angular/core';
import { type CanActivateChildFn, RedirectCommand, Router } from '@angular/router';
import { RefereeSessionStore } from './referee-session.store';

/** Réserve l'espace juge-arbitre aux sessions valides et renvoie les autres vers la connexion. */
export const refereeSessionGuard: CanActivateChildFn = (childRoute) => {
  const tournamentId = childRoute.paramMap.get('tournamentId') ?? '';
  if (inject(RefereeSessionStore).isAuthenticatedFor(tournamentId)) {
    return true;
  }
  const router = inject(Router);
  return new RedirectCommand(router.createUrlTree(['/t', tournamentId, 'admin', 'login']));
};
