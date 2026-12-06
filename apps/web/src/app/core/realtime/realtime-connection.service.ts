import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import {
  HEARTBEAT_EVENT_TYPE,
  HEARTBEAT_INTERVAL_MILLISECONDS,
  buildPublicEventsPath,
} from '@tablo/contracts';
import { Subject } from 'rxjs';
import { EVENT_SOURCE_FACTORY, type RealtimeEventSource } from './event-source-factory.token';
import { parseHeartbeatEventData } from './heartbeat-event.helper';
import {
  PUBLIC_REALTIME_EVENT_TYPES,
  type PublicRealtimeEvent,
  parsePublicRealtimeEvent,
} from './public-realtime-event.helper';
import type { RealtimeConnectionStatus } from './realtime-connection-status';

const STALE_STREAM_TIMEOUT_MILLISECONDS = 2 * HEARTBEAT_INTERVAL_MILLISECONDS;
const CLOSED_EVENT_SOURCE_READY_STATE = 2;
const RECREATE_AFTER_CLOSE_DELAY_MILLISECONDS = 3_000;

type TimeoutHandle = ReturnType<typeof setTimeout>;

/** Maintient le flux SSE public d'un tournoi et expose l'état de la connexion. */
@Injectable()
export class RealtimeConnectionService {
  private readonly createEventSource = inject(EVENT_SOURCE_FACTORY);
  private readonly connectionStatusState = signal<RealtimeConnectionStatus>('connecting');
  private readonly lastHeartbeatAtState = signal<Date | null>(null);
  private readonly reconnectedSubject = new Subject<void>();
  private readonly eventsSubject = new Subject<PublicRealtimeEvent>();

  private eventsPath: string | null = null;
  private eventSource: RealtimeEventSource | null = null;
  private staleTimeoutHandle: TimeoutHandle | null = null;
  private recreateTimeoutHandle: TimeoutHandle | null = null;
  private hasBeenConnected = false;

  readonly connectionStatus = this.connectionStatusState.asReadonly();
  readonly lastHeartbeatAt = this.lastHeartbeatAtState.asReadonly();

  /** Émet à chaque connexion réussie après la première, pour recharger un instantané REST. */
  readonly reconnected$ = this.reconnectedSubject.asObservable();

  /** Émet les changements de table, de match et de tableau annoncés par le serveur. */
  readonly events$ = this.eventsSubject.asObservable();

  constructor() {
    inject(DestroyRef).onDestroy(() => this.disconnect());
  }

  /** Ouvre le flux public du tournoi ; sans effet si ce flux est déjà suivi. */
  connect(tournamentId: string): void {
    const eventsPath = buildPublicEventsPath(tournamentId);
    if (eventsPath === this.eventsPath) {
      return;
    }
    this.disconnect();
    this.eventsPath = eventsPath;
    this.hasBeenConnected = false;
    this.connectionStatusState.set('connecting');
    this.openStream(eventsPath);
  }

  private disconnect(): void {
    this.closeStream();
    this.eventsPath = null;
  }

  private openStream(eventsPath: string): void {
    const eventSource = this.createEventSource(eventsPath);
    eventSource.addEventListener('open', () => this.handleOpen());
    eventSource.addEventListener(HEARTBEAT_EVENT_TYPE, (event) => this.handleHeartbeat(event));
    PUBLIC_REALTIME_EVENT_TYPES.forEach((eventType) =>
      eventSource.addEventListener(eventType, (event) => this.handleChange(eventType, event)),
    );
    eventSource.addEventListener('error', () => this.handleError(eventSource));
    this.eventSource = eventSource;
    this.armStaleTimeout();
  }

  private closeStream(): void {
    this.clearTimeouts();
    this.eventSource?.close();
    this.eventSource = null;
  }

  private recreateStream(): void {
    this.closeStream();
    if (this.eventsPath !== null) {
      this.openStream(this.eventsPath);
    }
  }

  private handleOpen(): void {
    this.connectionStatusState.set('connected');
    this.armStaleTimeout();
    if (this.hasBeenConnected) {
      this.reconnectedSubject.next();
    }
    this.hasBeenConnected = true;
  }

  private handleHeartbeat(event: MessageEvent): void {
    const heartbeatEventData = parseHeartbeatEventData(event.data);
    if (heartbeatEventData === null) {
      return;
    }
    this.lastHeartbeatAtState.set(new Date(heartbeatEventData.sentAt));
    this.armStaleTimeout();
  }

  private handleChange(eventType: string, event: MessageEvent): void {
    this.armStaleTimeout();
    const publicEvent = parsePublicRealtimeEvent(eventType, event.data);
    if (publicEvent !== null) {
      this.eventsSubject.next(publicEvent);
    }
  }

  private handleError(erroredEventSource: RealtimeEventSource): void {
    this.connectionStatusState.set('reconnecting');
    if (erroredEventSource.readyState === CLOSED_EVENT_SOURCE_READY_STATE) {
      this.scheduleRecreate();
    }
  }

  private scheduleRecreate(): void {
    this.clearRecreateTimeout();
    this.recreateTimeoutHandle = setTimeout(
      () => this.recreateStream(),
      RECREATE_AFTER_CLOSE_DELAY_MILLISECONDS,
    );
  }

  private armStaleTimeout(): void {
    this.clearStaleTimeout();
    this.staleTimeoutHandle = setTimeout(
      () => this.handleStaleStream(),
      STALE_STREAM_TIMEOUT_MILLISECONDS,
    );
  }

  private handleStaleStream(): void {
    this.connectionStatusState.set('reconnecting');
    this.recreateStream();
  }

  private clearTimeouts(): void {
    this.clearStaleTimeout();
    this.clearRecreateTimeout();
  }

  private clearStaleTimeout(): void {
    if (this.staleTimeoutHandle !== null) {
      clearTimeout(this.staleTimeoutHandle);
      this.staleTimeoutHandle = null;
    }
  }

  private clearRecreateTimeout(): void {
    if (this.recreateTimeoutHandle !== null) {
      clearTimeout(this.recreateTimeoutHandle);
      this.recreateTimeoutHandle = null;
    }
  }
}
