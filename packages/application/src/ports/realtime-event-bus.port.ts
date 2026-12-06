export type RealtimeAudience = 'PUBLIC' | 'ADMIN';

export interface RealtimeEvent {
  readonly type: string;
  readonly data: unknown;
  /** `PUBLIC` : tous les clients du tournoi ; `ADMIN` : uniquement le flux du juge-arbitre. */
  readonly audience: RealtimeAudience;
}

export interface PublishedRealtimeEvent extends RealtimeEvent {
  readonly sequenceNumber: number;
}

export type RealtimeEventListener = (event: PublishedRealtimeEvent) => void;

export type Unsubscribe = () => void;

/** Diffuse les événements d'un tournoi à tous les abonnés connectés à ce tournoi. */
export interface RealtimeEventBusPort {
  publish(tournamentId: string, event: RealtimeEvent): PublishedRealtimeEvent;
  subscribe(tournamentId: string, listener: RealtimeEventListener): Unsubscribe;
}
