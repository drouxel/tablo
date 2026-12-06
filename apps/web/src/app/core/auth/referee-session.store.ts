import { DOCUMENT } from '@angular/common';
import { Injectable, inject, signal } from '@angular/core';

export const REFEREE_SESSION_STORAGE_KEY = 'tablo.referee-session';

export interface RefereeSession {
  readonly tournamentId: string;
  readonly accessToken: string;
  readonly expiresAt: string;
}

function isRefereeSession(value: unknown): value is RefereeSession {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate['tournamentId'] === 'string' &&
    typeof candidate['accessToken'] === 'string' &&
    typeof candidate['expiresAt'] === 'string'
  );
}

function isExpired(session: RefereeSession): boolean {
  return !(Date.parse(session.expiresAt) > Date.now());
}

/** Conserve la session du juge-arbitre pour la durée de l'onglet. */
@Injectable({ providedIn: 'root' })
export class RefereeSessionStore {
  private readonly document = inject(DOCUMENT);
  private readonly sessionState = signal<RefereeSession | null>(this.readStoredSession());

  readonly session = this.sessionState.asReadonly();

  start(session: RefereeSession): void {
    this.sessionState.set(session);
    this.writeStoredSession(session);
  }

  clear(): void {
    this.sessionState.set(null);
    this.removeStoredSession();
  }

  /** Indique si une session non expirée existe pour ce tournoi ; une session expirée est effacée. */
  isAuthenticatedFor(tournamentId: string): boolean {
    return this.findAccessToken(tournamentId) !== null;
  }

  findAccessToken(tournamentId: string): string | null {
    const session = this.sessionState();
    if (session === null || session.tournamentId !== tournamentId) {
      return null;
    }
    if (isExpired(session)) {
      this.clear();
      return null;
    }
    return session.accessToken;
  }

  private readStoredSession(): RefereeSession | null {
    try {
      const storedValue = this.document.defaultView?.sessionStorage.getItem(
        REFEREE_SESSION_STORAGE_KEY,
      );
      const parsedValue: unknown = storedValue ? JSON.parse(storedValue) : null;
      return isRefereeSession(parsedValue) && !isExpired(parsedValue) ? parsedValue : null;
    } catch {
      return null;
    }
  }

  private writeStoredSession(session: RefereeSession): void {
    try {
      this.document.defaultView?.sessionStorage.setItem(
        REFEREE_SESSION_STORAGE_KEY,
        JSON.stringify(session),
      );
    } catch {
      return;
    }
  }

  private removeStoredSession(): void {
    try {
      this.document.defaultView?.sessionStorage.removeItem(REFEREE_SESSION_STORAGE_KEY);
    } catch {
      return;
    }
  }
}
