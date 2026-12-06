import type { RealtimeEvent, RealtimeEventBusPort } from '../../ports/realtime-event-bus.port';
import type { MatchRecord } from '../ports/competition-ports';

/** Notifications temps réel d'un changement de match : tables touchées, match, salle du juge-arbitre. */
export function changeNotifications(previous: MatchRecord, next: MatchRecord): RealtimeEvent[] {
  const tableNumbers = [previous.tableNumber, next.tableNumber].filter(
    (tableNumber, index, all): tableNumber is number =>
      tableNumber !== null && all.indexOf(tableNumber) === index,
  );
  return [
    ...tableNumbers.map((tableNumber) => tableChangedNotification(tableNumber)),
    { type: 'match-changed', data: { matchId: next.id }, audience: 'PUBLIC' },
    roomChangedNotification(),
  ];
}

export function tableChangedNotification(tableNumber: number): RealtimeEvent {
  return { type: 'table-changed', data: { tableNumber }, audience: 'PUBLIC' };
}

export function roomChangedNotification(): RealtimeEvent {
  return { type: 'room-changed', data: {}, audience: 'ADMIN' };
}

export function bracketChangedNotification(bracketId: string): RealtimeEvent {
  return { type: 'bracket-changed', data: { bracketId }, audience: 'PUBLIC' };
}

export function publishAll(
  eventBus: RealtimeEventBusPort,
  tournamentId: string,
  notifications: readonly RealtimeEvent[],
): void {
  notifications.forEach((notification) => eventBus.publish(tournamentId, notification));
}
