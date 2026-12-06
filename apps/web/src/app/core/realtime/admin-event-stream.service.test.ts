import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { HEARTBEAT_INTERVAL_MILLISECONDS } from '@tablo/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RefereeSessionStore } from '../auth/referee-session.store';
import type { AdminStreamEvent } from './admin-event.helper';
import {
  ADMIN_STREAM_RECONNECT_DELAYS_MILLISECONDS,
  ADMIN_STREAM_STALE_TIMEOUT_MILLISECONDS,
  AdminEventStreamService,
} from './admin-event-stream.service';
import { ADMIN_STREAM_OPENER } from './admin-stream-opener.token';
import { type FakeAdminStream, createFakeAdminStream } from './fake-admin-stream.test-support';

const TOURNAMENT_ID = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2b';
const OTHER_TOURNAMENT_ID = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2c';
const HEARTBEAT_DATA = { sentAt: '2026-03-14T10:00:00.000Z' };
const [FIRST_DELAY = 0] = ADMIN_STREAM_RECONNECT_DELAYS_MILLISECONDS;

describe('AdminEventStreamService', () => {
  let fakeStream: FakeAdminStream;
  let service: AdminEventStreamService;
  let receivedEvents: AdminStreamEvent[];
  let reconnectedCount: number;

  async function settle(milliseconds = 0): Promise<void> {
    await vi.advanceTimersByTimeAsync(milliseconds);
  }

  beforeEach(() => {
    vi.useFakeTimers();
    sessionStorage.clear();
    fakeStream = createFakeAdminStream();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        AdminEventStreamService,
        { provide: ADMIN_STREAM_OPENER, useValue: fakeStream.opener },
      ],
    });
    TestBed.inject(RefereeSessionStore).start({
      tournamentId: TOURNAMENT_ID,
      accessToken: 'jwt-token',
      expiresAt: '2099-01-01T00:00:00.000Z',
    });
    service = TestBed.inject(AdminEventStreamService);
    receivedEvents = [];
    reconnectedCount = 0;
    service.events$.subscribe((event) => receivedEvents.push(event));
    service.reconnected$.subscribe(() => (reconnectedCount += 1));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('opens the admin stream with the bearer token of the referee session', async () => {
    service.connect(TOURNAMENT_ID);
    await settle();

    expect(fakeStream.connections).toHaveLength(1);
    expect(fakeStream.lastConnection().request).toMatchObject({
      url: `/api/t/${TOURNAMENT_ID}/events/admin`,
      accessToken: 'jwt-token',
    });
    expect(service.connectionStatus()).toBe('connected');
    expect(service.lastEventAt()).toBeNull();
    expect(reconnectedCount).toBe(0);
  });

  it('reports connecting until the response arrives', () => {
    service.connect(TOURNAMENT_ID);

    expect(service.connectionStatus()).toBe('connecting');
  });

  it('does not reopen the stream of the tournament already followed', async () => {
    service.connect(TOURNAMENT_ID);
    service.connect(TOURNAMENT_ID);
    await settle();

    expect(fakeStream.connections).toHaveLength(1);
  });

  it('switches to another tournament and closes the previous stream', async () => {
    service.connect(TOURNAMENT_ID);
    await settle();
    const firstConnection = fakeStream.lastConnection();
    TestBed.inject(RefereeSessionStore).start({
      tournamentId: OTHER_TOURNAMENT_ID,
      accessToken: 'other-token',
      expiresAt: '2099-01-01T00:00:00.000Z',
    });

    service.connect(OTHER_TOURNAMENT_ID);
    await settle();

    expect(firstConnection.isAborted()).toBe(true);
    expect(fakeStream.connections).toHaveLength(2);
    expect(fakeStream.lastConnection().request.accessToken).toBe('other-token');
    expect(service.connectionStatus()).toBe('connected');
  });

  it('publishes typed events and records when the last one arrived', async () => {
    vi.setSystemTime(new Date('2026-03-14T10:00:05.000Z'));
    service.connect(TOURNAMENT_ID);
    await settle();

    fakeStream.lastConnection().emit('room-changed', {});
    fakeStream.lastConnection().emit('score-submitted', { matchId: 'm1', tableNumber: 4 });
    await settle();

    expect(receivedEvents).toEqual([
      { type: 'room-changed' },
      { type: 'score-submitted', matchId: 'm1', tableNumber: 4 },
    ]);
    expect(service.lastEventAt()).toEqual(new Date('2026-03-14T10:00:05.000Z'));
  });

  it('assembles events split across chunks', async () => {
    service.connect(TOURNAMENT_ID);
    await settle();
    const connection = fakeStream.lastConnection();

    connection.push('event: table-chan');
    connection.push('ged\ndata: {"tableNumber"');
    await settle();
    expect(receivedEvents).toEqual([]);
    connection.push(':3}\n\n');
    await settle();

    expect(receivedEvents).toEqual([{ type: 'table-changed', tableNumber: 3 }]);
  });

  it('ignores unknown and invalid events', async () => {
    service.connect(TOURNAMENT_ID);
    await settle();

    fakeStream.lastConnection().emit('mystery', {});
    fakeStream.lastConnection().emit('score-submitted', { matchId: 7 });
    await settle();

    expect(receivedEvents).toEqual([]);
    expect(service.lastEventAt()).toBeNull();
  });

  it('reconnects after the stream ends and announces the reconnection', async () => {
    service.connect(TOURNAMENT_ID);
    await settle();

    fakeStream.lastConnection().end();
    await settle();
    expect(service.connectionStatus()).toBe('reconnecting');
    await settle(FIRST_DELAY);

    expect(fakeStream.connections).toHaveLength(2);
    expect(service.connectionStatus()).toBe('connected');
    expect(reconnectedCount).toBe(1);
  });

  it('backs off between failed attempts and starts over after a success', async () => {
    const [first = 0, second = 0, third = 0] = ADMIN_STREAM_RECONNECT_DELAYS_MILLISECONDS;
    fakeStream.isOffline = true;
    service.connect(TOURNAMENT_ID);
    await settle();
    expect(service.connectionStatus()).toBe('reconnecting');
    expect(fakeStream.attemptCount).toBe(1);

    await settle(first - 1);
    expect(fakeStream.attemptCount).toBe(1);
    await settle(1);
    expect(fakeStream.attemptCount).toBe(2);
    await settle(second - 1);
    expect(fakeStream.attemptCount).toBe(2);
    await settle(1);
    expect(fakeStream.attemptCount).toBe(3);

    fakeStream.isOffline = false;
    await settle(third);
    expect(service.connectionStatus()).toBe('connected');
    expect(reconnectedCount).toBe(1);

    fakeStream.lastConnection().end();
    await settle(first);
    expect(fakeStream.attemptCount).toBe(5);
  });

  it('caps the delay between attempts', async () => {
    const lastDelay = ADMIN_STREAM_RECONNECT_DELAYS_MILLISECONDS.at(-1) ?? 0;
    fakeStream.isOffline = true;
    service.connect(TOURNAMENT_ID);
    await settle();
    for (const delay of ADMIN_STREAM_RECONNECT_DELAYS_MILLISECONDS) {
      await settle(delay);
    }
    const attemptsBefore = fakeStream.attemptCount;

    await settle(lastDelay - 1);
    expect(fakeStream.attemptCount).toBe(attemptsBefore);
    await settle(1);
    expect(fakeStream.attemptCount).toBe(attemptsBefore + 1);
  });

  it('reconnects when nothing arrives within two heartbeat intervals', async () => {
    service.connect(TOURNAMENT_ID);
    await settle();
    const staleConnection = fakeStream.lastConnection();

    await settle(ADMIN_STREAM_STALE_TIMEOUT_MILLISECONDS - 1);
    expect(staleConnection.isAborted()).toBe(false);
    await settle(1);

    expect(staleConnection.isAborted()).toBe(true);
    expect(service.connectionStatus()).toBe('reconnecting');
    await settle(FIRST_DELAY);
    expect(fakeStream.connections).toHaveLength(2);
    expect(reconnectedCount).toBe(1);
  });

  it('postpones the stale timeout on every heartbeat', async () => {
    service.connect(TOURNAMENT_ID);
    await settle();

    await settle(HEARTBEAT_INTERVAL_MILLISECONDS);
    fakeStream.lastConnection().emit('heartbeat', HEARTBEAT_DATA);
    await settle(ADMIN_STREAM_STALE_TIMEOUT_MILLISECONDS - 1);

    expect(fakeStream.lastConnection().isAborted()).toBe(false);
    expect(fakeStream.connections).toHaveLength(1);
  });

  it('gives up a connection that never answers', async () => {
    service.connect(TOURNAMENT_ID);

    await settle(ADMIN_STREAM_STALE_TIMEOUT_MILLISECONDS);

    expect(fakeStream.lastConnection().isAborted()).toBe(true);
  });

  it('clears the session and goes to the login page when the token is refused', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fakeStream.nextStatus = 401;

    service.connect(TOURNAMENT_ID);
    await settle();
    await settle(FIRST_DELAY * 2);

    expect(TestBed.inject(RefereeSessionStore).session()).toBeNull();
    expect(navigate).toHaveBeenCalledWith(['/t', TOURNAMENT_ID, 'admin', 'login']);
    expect(fakeStream.connections).toHaveLength(1);
    expect(service.connectionStatus()).toBe('reconnecting');
  });

  it('does not open a stream without referee session', async () => {
    TestBed.inject(RefereeSessionStore).clear();

    service.connect(TOURNAMENT_ID);
    await settle(FIRST_DELAY * 2);

    expect(fakeStream.connections).toHaveLength(0);
  });

  it('reconnects when the response has no body', async () => {
    fakeStream.isBodyMissing = true;
    service.connect(TOURNAMENT_ID);
    await settle();

    expect(service.connectionStatus()).toBe('reconnecting');
    fakeStream.isBodyMissing = false;
    await settle(FIRST_DELAY);
    expect(service.connectionStatus()).toBe('connected');
  });

  it('closes the stream and stops timers when destroyed', async () => {
    service.connect(TOURNAMENT_ID);
    await settle();
    const connection = fakeStream.lastConnection();

    TestBed.resetTestingModule();
    await settle(ADMIN_STREAM_STALE_TIMEOUT_MILLISECONDS * 2);

    expect(connection.isAborted()).toBe(true);
    expect(fakeStream.connections).toHaveLength(1);
  });

  it('does not reconnect after destruction while a retry is pending', async () => {
    service.connect(TOURNAMENT_ID);
    await settle();
    fakeStream.lastConnection().end();
    await settle();

    TestBed.resetTestingModule();
    await settle(FIRST_DELAY * 2);

    expect(fakeStream.connections).toHaveLength(1);
  });
});
