import type {
  PublishedRealtimeEvent,
  RealtimeEvent,
  RealtimeEventBusPort,
  RealtimeEventListener,
  Unsubscribe,
} from '@tablo/application';

export class InMemoryRealtimeEventBus implements RealtimeEventBusPort {
  private readonly listenersByTournamentId = new Map<string, Set<RealtimeEventListener>>();
  private readonly lastSequenceNumberByTournamentId = new Map<string, number>();

  publish(tournamentId: string, event: RealtimeEvent): PublishedRealtimeEvent {
    const publishedEvent = { ...event, sequenceNumber: this.nextSequenceNumber(tournamentId) };
    const listeners = [...(this.listenersByTournamentId.get(tournamentId) ?? [])];
    listeners.forEach((listener) => this.notifyOrDrop(tournamentId, listener, publishedEvent));
    return publishedEvent;
  }

  subscribe(tournamentId: string, listener: RealtimeEventListener): Unsubscribe {
    const listeners = this.listenersByTournamentId.get(tournamentId) ?? new Set();
    listeners.add(listener);
    this.listenersByTournamentId.set(tournamentId, listeners);
    return () => this.removeListener(tournamentId, listener);
  }

  private nextSequenceNumber(tournamentId: string): number {
    const sequenceNumber = (this.lastSequenceNumberByTournamentId.get(tournamentId) ?? 0) + 1;
    this.lastSequenceNumberByTournamentId.set(tournamentId, sequenceNumber);
    return sequenceNumber;
  }

  private notifyOrDrop(
    tournamentId: string,
    listener: RealtimeEventListener,
    event: PublishedRealtimeEvent,
  ): void {
    try {
      listener(event);
    } catch {
      this.removeListener(tournamentId, listener);
    }
  }

  private removeListener(tournamentId: string, listener: RealtimeEventListener): void {
    const listeners = this.listenersByTournamentId.get(tournamentId);
    listeners?.delete(listener);
    if (listeners?.size === 0) {
      this.listenersByTournamentId.delete(tournamentId);
    }
  }
}
