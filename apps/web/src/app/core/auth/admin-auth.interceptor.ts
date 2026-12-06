import { HttpErrorResponse, type HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { parseAdminRequestUrl } from './admin-request-url.helper';
import { RefereeSessionStore } from './referee-session.store';

const UNAUTHORIZED_STATUS = 401;

/** Authentifie les appels d'administration et renvoie vers la connexion quand le jeton est refusé. */
export const adminAuthInterceptor: HttpInterceptorFn = (request, next) => {
  const adminTarget = parseAdminRequestUrl(request.url);
  if (adminTarget === null) {
    return next(request);
  }
  const sessionStore = inject(RefereeSessionStore);
  const router = inject(Router);
  const accessToken = sessionStore.findAccessToken(adminTarget.tournamentId);
  const authorizedRequest =
    accessToken === null
      ? request
      : request.clone({ setHeaders: { Authorization: `Bearer ${accessToken}` } });

  return next(authorizedRequest).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && error.status === UNAUTHORIZED_STATUS) {
        sessionStore.clear();
        void router.navigate(['/t', adminTarget.tournamentId, 'admin', 'login']);
      }
      return throwError(() => error);
    }),
  );
};
