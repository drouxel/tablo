import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { HEARTBEAT_INTERVAL_MILLISECONDS, buildAdminEventsPath } from '@tablo/contracts';
import { Subject } from 'rxjs';
import { RefereeSessionStore } from '../auth/referee-session.store';
import { type AdminStreamEvent, parseAdminStreamEvent } from './admin-event.helper';
import { ADMIN_STREAM_OPENER } from './admin-stream-opener.token';
import type { RealtimeConnectionStatus } from './realtime-connection-status';
import { type SseMessage, createSseParser } from './sse-parser.helper';

export const ADMIN_STREAM_STALE_TIMEOUT_MILLISECONDS = 2 * HEARTBEAT_INTERVAL_MILLISECONDS;
export const ADMIN_STREAM_RECONNECT_DELAYS_MILLISECONDS: readonly number[] = [
  1_000, 2_000, 5_000, 10_000, 30_000,
];

const UNAUTHORIZED_STATUS = 401;
const SUCCESS_STATUS_MIN = 200;
const SUCCESS_STATUS_MAX = 299;

type TimeoutHandle = ReturnType<typeof setTimeout>;

/** Suit le flux SSE d'administration (authentifié par `fetch`) et le rouvre dès qu'il se coupe ou se tait. */
@Injectable()
export class AdminEventStreamService {
  private readonly openStream = inject(ADMIN_STREAM_OPENER);
  private readonly sessionStore = inject(RefereeSessionStore);
  private readonly router = inject(Router);
  private readonly connectionStatusState = signal<RealtimeConnectionStatus>('connecting');
  private readonly lastEventAtState = signal<Date | null>(null);
  private readonly eventsSubject = new Subject<AdminStreamEvent>();
  private readonly reconnectedSubject = new Subject<void>();

  private tournamentId: string | null = null;
  private generation = 0;
  private abortController: AbortController | null = null;
  private staleTimeoutHandle: TimeoutHandle | null = null;
  private retryTimeoutHandle: TimeoutHandle | null = null;
  private failedAttemptCount = 0;
  private hasLostConnection = false;

  readonly connectionStatus = this.connectionStatusState.asReadonly();
  readonly lastEventAt = this.lastEventAtState.asReadonly();
  readonly events$ = this.eventsSubject.asObservable();

  /** Émet à chaque connexion réussie qui suit une coupure, pour recharger un instantané REST. */
  readonly reconnected$ = this.reconnectedSubject.asObservable();

  constructor() {
    inject(DestroyRef).onDestroy(() => this.disconnect());
  }

  /** Ouvre le flux du tournoi ; sans effet si ce flux est déjà suivi. */
  connect(tournamentId: string): void {
    if (tournamentId === this.tournamentId) {
      return;
    }
    this.disconnect();
    this.tournamentId = tournamentId;
    this.connectionStatusState.set('connecting');
    this.lastEventAtState.set(null);
    this.failedAttemptCount = 0;
    this.hasLostConnection = false;
    void this.runConnection(this.generation, tournamentId);
  }

  private disconnect(): void {
    this.generation += 1;
    this.tournamentId = null;
    this.abortController?.abort();
    this.abortController = null;
    this.clearStaleTimeout();
    this.clearRetryTimeout();
  }

  private async runConnection(generation: number, tournamentId: string): Promise<void> {
    const abortController = new AbortController();
    this.abortController = abortController;
    this.armStaleTimeout(abortController);
    try {
      await this.consumeStream(generation, tournamentId, abortController);
    } catch {
      this.failedAttemptCount += 1;
    }
    if (generation === this.generation) {
      this.clearStaleTimeout();
      this.handleStreamEnd(generation, tournamentId);
    }
  }

  private async consumeStream(
    generation: number,
    tournamentId: string,
    abortController: AbortController,
  ): Promise<void> {
    const accessToken = this.sessionStore.findAccessToken(tournamentId);
    if (accessToken === null) {
      throw new Error('No referee session');
    }
    const response = await this.openStream({
      url: buildAdminEventsPath(tournamentId),
      accessToken,
      signal: abortController.signal,
    });
    if (response.status === UNAUTHORIZED_STATUS) {
      this.rejectSession(tournamentId);
      throw new Error('Unauthorized');
    }
    const isSuccess =
      response.status >= SUCCESS_STATUS_MIN && response.status <= SUCCESS_STATUS_MAX;
    if (!isSuccess || response.body === null || generation !== this.generation) {
      throw new Error('Stream unavailable');
    }
    this.handleOpen();
    await this.readStream(response.body, abortController);
  }

  private async readStream(
    body: ReadableStream<Uint8Array>,
    abortController: AbortController,
  ): Promise<void> {
    const reader = body.getReader();
    const decoder = new TextDecoder();
    const parser = createSseParser();
    try {
      for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
        this.armStaleTimeout(abortController);
        this.publishMessages(parser.feed(decoder.decode(chunk.value, { stream: true })));
      }
    } finally {
      reader.cancel().catch(() => undefined);
    }
  }

  private publishMessages(messages: readonly SseMessage[]): void {
    for (const message of messages) {
      const event = parseAdminStreamEvent(message);
      if (event !== null) {
        this.lastEventAtState.set(new Date());
        this.eventsSubject.next(event);
      }
    }
  }

  private handleOpen(): void {
    this.failedAttemptCount = 0;
    this.connectionStatusState.set('connected');
    if (this.hasLostConnection) {
      this.hasLostConnection = false;
      this.reconnectedSubject.next();
    }
  }

  private handleStreamEnd(generation: number, tournamentId: string): void {
    this.hasLostConnection = true;
    this.connectionStatusState.set('reconnecting');
    if (this.sessionStore.findAccessToken(tournamentId) === null) {
      return;
    }
    const delayIndex = Math.min(
      Math.max(this.failedAttemptCount - 1, 0),
      ADMIN_STREAM_RECONNECT_DELAYS_MILLISECONDS.length - 1,
    );
    this.retryTimeoutHandle = setTimeout(() => {
      this.retryTimeoutHandle = null;
      if (generation === this.generation) {
        void this.runConnection(generation, tournamentId);
      }
    }, ADMIN_STREAM_RECONNECT_DELAYS_MILLISECONDS[delayIndex]);
  }

  private rejectSession(tournamentId: string): void {
    this.sessionStore.clear();
    void this.router.navigate(['/t', tournamentId, 'admin', 'login']);
  }

  private armStaleTimeout(abortController: AbortController): void {
    this.clearStaleTimeout();
    this.staleTimeoutHandle = setTimeout(
      () => abortController.abort(),
      ADMIN_STREAM_STALE_TIMEOUT_MILLISECONDS,
    );
  }

  private clearStaleTimeout(): void {
    if (this.staleTimeoutHandle !== null) {
      clearTimeout(this.staleTimeoutHandle);
      this.staleTimeoutHandle = null;
    }
  }

  private clearRetryTimeout(): void {
    if (this.retryTimeoutHandle !== null) {
      clearTimeout(this.retryTimeoutHandle);
      this.retryTimeoutHandle = null;
    }
  }
}
