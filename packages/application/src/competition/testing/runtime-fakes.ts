import type { ClockPort } from '../../ports/clock.port';
import type {
  PublishedRealtimeEvent,
  RealtimeEvent,
  RealtimeEventBusPort,
  Unsubscribe,
} from '../../ports/realtime-event-bus.port';

export class RecordingEventBus implements RealtimeEventBusPort {
  readonly published: (RealtimeEvent & { readonly tournamentId: string })[] = [];

  publish(tournamentId: string, event: RealtimeEvent): PublishedRealtimeEvent {
    this.published.push({ ...event, tournamentId });
    return { ...event, sequenceNumber: this.published.length };
  }

  subscribe(): Unsubscribe {
    return () => undefined;
  }

  typesOf(audience?: RealtimeEvent['audience']): string[] {
    return this.published
      .filter((event) => audience === undefined || event.audience === audience)
      .map((event) => event.type);
  }

  clear(): void {
    this.published.length = 0;
  }
}

export class MutableClock implements ClockPort {
  constructor(private current = new Date('2026-11-28T10:00:00.000Z')) {}

  now(): Date {
    return this.current;
  }

  advanceMinutes(minutes: number): void {
    this.current = new Date(this.current.getTime() + minutes * 60_000);
  }
}
