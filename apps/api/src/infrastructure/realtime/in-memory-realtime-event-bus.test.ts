import { describe, expect, it } from 'vitest';
import { InMemoryRealtimeEventBus } from './in-memory-realtime-event-bus';

const FIRST_TOURNAMENT_ID = '0192f3a4-7b1c-7d2e-8f3a-5c6d7e8f9a0b';
const SECOND_TOURNAMENT_ID = '0192f3a4-7b1c-7d2e-8f3a-5c6d7e8f9a0c';

describe('InMemoryRealtimeEventBus', () => {
  it('delivers a published event to the subscribers of the same tournament only', () => {
    const bus = new InMemoryRealtimeEventBus();
    const firstTournamentEvents: unknown[] = [];
    const secondTournamentEvents: unknown[] = [];
    bus.subscribe(FIRST_TOURNAMENT_ID, (event) => firstTournamentEvents.push(event));
    bus.subscribe(SECOND_TOURNAMENT_ID, (event) => secondTournamentEvents.push(event));

    bus.publish(FIRST_TOURNAMENT_ID, {
      type: 'table-called',
      audience: 'PUBLIC',
      data: { tableNumber: 4 },
    });

    expect(firstTournamentEvents).toEqual([
      { type: 'table-called', audience: 'PUBLIC', data: { tableNumber: 4 }, sequenceNumber: 1 },
    ]);
    expect(secondTournamentEvents).toEqual([]);
  });

  it('numbers events sequentially per tournament', () => {
    const bus = new InMemoryRealtimeEventBus();

    const firstSequenceNumber = bus.publish(FIRST_TOURNAMENT_ID, {
      type: 'a',
      audience: 'PUBLIC',
      data: null,
    });
    const secondSequenceNumber = bus.publish(FIRST_TOURNAMENT_ID, {
      type: 'b',
      audience: 'PUBLIC',
      data: null,
    });
    const otherTournamentSequenceNumber = bus.publish(SECOND_TOURNAMENT_ID, {
      type: 'c',
      audience: 'PUBLIC',
      data: null,
    });

    expect(firstSequenceNumber.sequenceNumber).toBe(1);
    expect(secondSequenceNumber.sequenceNumber).toBe(2);
    expect(otherTournamentSequenceNumber.sequenceNumber).toBe(1);
  });

  it('stops delivering events after unsubscribe', () => {
    const bus = new InMemoryRealtimeEventBus();
    const receivedEvents: unknown[] = [];
    const unsubscribe = bus.subscribe(FIRST_TOURNAMENT_ID, (event) => receivedEvents.push(event));

    unsubscribe();
    bus.publish(FIRST_TOURNAMENT_ID, { type: 'a', audience: 'PUBLIC', data: null });

    expect(receivedEvents).toEqual([]);
  });

  it('drops a failing subscriber without disturbing the others', () => {
    const bus = new InMemoryRealtimeEventBus();
    const receivedEvents: unknown[] = [];
    let failingListenerCallCount = 0;
    bus.subscribe(FIRST_TOURNAMENT_ID, () => {
      failingListenerCallCount += 1;
      throw new Error('connection closed');
    });
    bus.subscribe(FIRST_TOURNAMENT_ID, (event) => receivedEvents.push(event));

    bus.publish(FIRST_TOURNAMENT_ID, { type: 'a', audience: 'PUBLIC', data: null });
    bus.publish(FIRST_TOURNAMENT_ID, { type: 'b', audience: 'PUBLIC', data: null });

    expect(failingListenerCallCount).toBe(1);
    expect(receivedEvents).toHaveLength(2);
  });
});
