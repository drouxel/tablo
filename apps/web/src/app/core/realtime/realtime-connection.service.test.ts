import { TestBed } from '@angular/core/testing';
import { HEARTBEAT_INTERVAL_MILLISECONDS } from '@tablo/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EVENT_SOURCE_FACTORY } from './event-source-factory.token';
import {
  type FakeEventSource,
  createFakeEventSourceFactory,
} from './fake-event-source.test-support';
import type { PublicRealtimeEvent } from './public-realtime-event.helper';
import { RealtimeConnectionService } from './realtime-connection.service';

const TOURNAMENT_ID = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2b';
const OTHER_TOURNAMENT_ID = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2c';
const STALE_TIMEOUT_MILLISECONDS = 2 * HEARTBEAT_INTERVAL_MILLISECONDS;
const RECREATE_DELAY_MILLISECONDS = 3_000;
const HEARTBEAT_SENT_AT = '2026-03-14T10:00:00.000Z';

describe('RealtimeConnectionService', () => {
  let instances: FakeEventSource[];
  let service: RealtimeConnectionService;
  let reconnectedCount: number;

  function currentEventSource(): FakeEventSource {
    const lastEventSource = instances.at(-1);
    if (lastEventSource === undefined) {
      throw new Error('No event source created');
    }
    return lastEventSource;
  }

  beforeEach(() => {
    vi.useFakeTimers();
    const fakeFactory = createFakeEventSourceFactory();
    instances = fakeFactory.instances;
    TestBed.configureTestingModule({
      providers: [
        RealtimeConnectionService,
        { provide: EVENT_SOURCE_FACTORY, useValue: fakeFactory.factory },
      ],
    });
    service = TestBed.inject(RealtimeConnectionService);
    reconnectedCount = 0;
    service.reconnected$.subscribe(() => (reconnectedCount += 1));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('opens the public events stream of the tournament', () => {
    service.connect(TOURNAMENT_ID);

    expect(instances.map((eventSource) => eventSource.url)).toEqual([
      `/api/t/${TOURNAMENT_ID}/events/public`,
    ]);
    expect(service.connectionStatus()).toBe('connecting');
    expect(service.lastHeartbeatAt()).toBeNull();
  });

  it('does not reopen the stream of a tournament already followed', () => {
    service.connect(TOURNAMENT_ID);
    service.connect(TOURNAMENT_ID);

    expect(instances).toHaveLength(1);
  });

  it('switches to the stream of another tournament', () => {
    service.connect(TOURNAMENT_ID);
    const firstEventSource = currentEventSource();
    firstEventSource.open();

    service.connect(OTHER_TOURNAMENT_ID);

    expect(firstEventSource.isClosed).toBe(true);
    expect(instances).toHaveLength(2);
    expect(service.connectionStatus()).toBe('connecting');
  });

  it('reports connected on open without announcing a reconnection', () => {
    service.connect(TOURNAMENT_ID);

    currentEventSource().open();

    expect(service.connectionStatus()).toBe('connected');
    expect(reconnectedCount).toBe(0);
  });

  it('emits typed table, match and bracket changes and ignores invalid ones', () => {
    const events: PublicRealtimeEvent[] = [];
    service.events$.subscribe((event) => events.push(event));
    service.connect(TOURNAMENT_ID);
    const eventSource = currentEventSource();

    eventSource.dispatch('table-changed', JSON.stringify({ tableNumber: 4 }));
    eventSource.dispatch('match-changed', JSON.stringify({ matchId: 'match-1' }));
    eventSource.dispatch('bracket-changed', JSON.stringify({ bracketId: 'bracket-1' }));
    eventSource.dispatch('table-changed', 'not json');
    eventSource.dispatch('match-changed', JSON.stringify({}));

    expect(events).toEqual([
      { type: 'table-changed', tableNumber: 4 },
      { type: 'match-changed', matchId: 'match-1' },
      { type: 'bracket-changed', bracketId: 'bracket-1' },
    ]);
  });

  it('postpones the stale timeout on every change event', () => {
    service.connect(TOURNAMENT_ID);
    currentEventSource().open();

    vi.advanceTimersByTime(HEARTBEAT_INTERVAL_MILLISECONDS);
    currentEventSource().dispatch('table-changed', JSON.stringify({ tableNumber: 1 }));
    vi.advanceTimersByTime(STALE_TIMEOUT_MILLISECONDS - 1);

    expect(instances).toHaveLength(1);
  });

  it('records the date of valid heartbeats', () => {
    service.connect(TOURNAMENT_ID);

    currentEventSource().heartbeat(HEARTBEAT_SENT_AT);

    expect(service.lastHeartbeatAt()).toEqual(new Date(HEARTBEAT_SENT_AT));
  });

  it('ignores heartbeats with invalid content', () => {
    service.connect(TOURNAMENT_ID);
    const eventSource = currentEventSource();

    eventSource.dispatch('heartbeat', 'not json');
    eventSource.dispatch('heartbeat', JSON.stringify({ sentAt: 'yesterday' }));
    eventSource.dispatch('heartbeat');

    expect(service.lastHeartbeatAt()).toBeNull();
  });

  it('reports reconnecting on error then announces the next successful connection', () => {
    service.connect(TOURNAMENT_ID);
    const eventSource = currentEventSource();
    eventSource.open();

    eventSource.failAndKeepRetrying();
    expect(service.connectionStatus()).toBe('reconnecting');

    eventSource.open();
    expect(service.connectionStatus()).toBe('connected');
    expect(reconnectedCount).toBe(1);
  });

  it('does not announce a reconnection when the first connection comes after an error', () => {
    service.connect(TOURNAMENT_ID);
    const eventSource = currentEventSource();

    eventSource.failAndKeepRetrying();
    eventSource.open();

    expect(reconnectedCount).toBe(0);
  });

  it('recreates a stream closed by the browser after a delay', () => {
    service.connect(TOURNAMENT_ID);
    const closedEventSource = currentEventSource();
    closedEventSource.open();

    closedEventSource.failAndGiveUp();
    expect(instances).toHaveLength(1);
    vi.advanceTimersByTime(RECREATE_DELAY_MILLISECONDS);

    expect(closedEventSource.isClosed).toBe(true);
    expect(instances).toHaveLength(2);
    currentEventSource().open();
    expect(reconnectedCount).toBe(1);
  });

  it('keeps a single pending recreation when errors repeat', () => {
    service.connect(TOURNAMENT_ID);
    const eventSource = currentEventSource();

    eventSource.failAndGiveUp();
    eventSource.failAndGiveUp();
    vi.advanceTimersByTime(RECREATE_DELAY_MILLISECONDS);

    expect(instances).toHaveLength(2);
  });

  it('recreates the stream when nothing arrives within two heartbeat intervals', () => {
    service.connect(TOURNAMENT_ID);
    const staleEventSource = currentEventSource();
    staleEventSource.open();

    vi.advanceTimersByTime(STALE_TIMEOUT_MILLISECONDS - 1);
    expect(instances).toHaveLength(1);
    vi.advanceTimersByTime(1);

    expect(staleEventSource.isClosed).toBe(true);
    expect(instances).toHaveLength(2);
    expect(service.connectionStatus()).toBe('reconnecting');
    currentEventSource().open();
    expect(service.connectionStatus()).toBe('connected');
    expect(reconnectedCount).toBe(1);
  });

  it('postpones the stale timeout on every heartbeat', () => {
    service.connect(TOURNAMENT_ID);
    currentEventSource().open();

    vi.advanceTimersByTime(HEARTBEAT_INTERVAL_MILLISECONDS);
    currentEventSource().heartbeat(HEARTBEAT_SENT_AT);
    vi.advanceTimersByTime(STALE_TIMEOUT_MILLISECONDS - 1);

    expect(instances).toHaveLength(1);
  });

  it('closes the stream and stops timers when destroyed', () => {
    service.connect(TOURNAMENT_ID);
    const eventSource = currentEventSource();
    eventSource.open();

    TestBed.resetTestingModule();
    vi.advanceTimersByTime(STALE_TIMEOUT_MILLISECONDS * 2);

    expect(eventSource.isClosed).toBe(true);
    expect(instances).toHaveLength(1);
  });

  it('does not recreate a stream after destruction while a recreation is pending', () => {
    service.connect(TOURNAMENT_ID);
    currentEventSource().failAndGiveUp();

    TestBed.resetTestingModule();
    vi.advanceTimersByTime(RECREATE_DELAY_MILLISECONDS);

    expect(instances).toHaveLength(1);
  });
});
