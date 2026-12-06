import type { RealtimeEventBusPort } from '@tablo/application';
import {
  CREATE_TOURNAMENT_PATH,
  buildAdminEventsPath,
  buildPublicEventsPath,
  createTournamentResponseSchema,
} from '@tablo/contracts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createTestServer,
  listenOnRandomPort,
  type TestServer,
} from '../../../test-support/create-test-server';
import { openEventStream, type OpenedEventStream } from '../../../test-support/read-event-stream';

const TOURNAMENT_ID = '0192f3a4-7b1c-7d2e-8f3a-5c6d7e8f9a0b';

describe('GET /api/t/:tournamentId/events/public', () => {
  let testServer: TestServer | undefined;
  let openedStream: OpenedEventStream | undefined;

  afterEach(async () => {
    openedStream?.close();
    await testServer?.server.close();
    await testServer?.dependencies.database.destroy();
    testServer = undefined;
    openedStream = undefined;
  });

  async function startServerAndOpenStream(
    overrides: Parameters<typeof createTestServer>[0] = {},
  ): Promise<TestServer> {
    testServer = await createTestServer(overrides);
    const baseUrl = await listenOnRandomPort(testServer.server);
    openedStream = await openEventStream(baseUrl + buildPublicEventsPath(TOURNAMENT_ID));
    return testServer;
  }

  it('opens an event stream and relays published events with their sequence number', async () => {
    const { dependencies } = await startServerAndOpenStream();
    await openedStream?.readUntilIncludes('retry: 3000');

    dependencies.realtimeEventBus.publish(TOURNAMENT_ID, {
      type: 'table-called',
      audience: 'PUBLIC',
      data: { tableNumber: 6 },
    });

    const receivedText = await openedStream?.readUntilIncludes('"tableNumber":6');
    expect(openedStream?.response.headers.get('content-type')).toContain('text/event-stream');
    expect(receivedText).toContain('id: 1\nevent: table-called\ndata: {"tableNumber":6}\n\n');
  });

  it('does not relay events of another tournament', async () => {
    const { dependencies } = await startServerAndOpenStream({ heartbeatIntervalMilliseconds: 20 });

    dependencies.realtimeEventBus.publish('0192f3a4-7b1c-7d2e-8f3a-5c6d7e8f9a0c', {
      type: 'table-called',
      audience: 'PUBLIC',
      data: { tableNumber: 9 },
    });

    const receivedText = await openedStream?.readUntilIncludes('event: heartbeat');
    expect(receivedText).not.toContain('table-called');
  });

  it('does not relay events reserved for the referee', async () => {
    const { dependencies } = await startServerAndOpenStream({ heartbeatIntervalMilliseconds: 20 });

    dependencies.realtimeEventBus.publish(TOURNAMENT_ID, {
      type: 'score-submitted',
      audience: 'ADMIN',
      data: { matchId: 'm', tableNumber: 1 },
    });

    const receivedText = await openedStream?.readUntilIncludes('event: heartbeat');
    expect(receivedText).not.toContain('score-submitted');
  });

  it('sends a heartbeat at the configured interval', async () => {
    await startServerAndOpenStream({ heartbeatIntervalMilliseconds: 20 });

    const receivedText = await openedStream?.readUntilIncludes('event: heartbeat');

    expect(receivedText).toMatch(/event: heartbeat\ndata: \{"sentAt":"[^"]+"\}\n\n/);
  });

  it('rejects a tournament identifier that is not a UUID v7', async () => {
    testServer = await createTestServer();

    const response = await testServer.server.inject({
      method: 'GET',
      url: buildPublicEventsPath('tournoi-automne'),
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({ error: 'INVALID_REQUEST' });
  });

  it('unsubscribes from the bus when the client disconnects', async () => {
    const unsubscribe = vi.fn();
    const realtimeEventBus: RealtimeEventBusPort = {
      publish: vi.fn(),
      subscribe: vi.fn(() => unsubscribe),
    };
    await startServerAndOpenStream({ realtimeEventBus });
    await openedStream?.readUntilIncludes('retry: 3000');

    openedStream?.close();

    await vi.waitFor(() => expect(unsubscribe).toHaveBeenCalledOnce());
  });

  it('shuts down while a client is still connected', async () => {
    await startServerAndOpenStream();
    await openedStream?.readUntilIncludes('retry: 3000');

    await expect(testServer?.server.close()).resolves.toBeUndefined();
  });
});

describe('GET /api/t/:tournamentId/events/admin', () => {
  let testServer: TestServer | undefined;
  let openedStream: OpenedEventStream | undefined;

  afterEach(async () => {
    openedStream?.close();
    await testServer?.server.close();
    await testServer?.dependencies.database.destroy();
    testServer = undefined;
    openedStream = undefined;
  });

  async function createTournament() {
    testServer = await createTestServer();
    const response = await testServer.server.inject({
      method: 'POST',
      url: CREATE_TOURNAMENT_PATH,
      payload: {
        name: 'Open',
        date: '2026-11-28',
        tableCount: 2,
        multiBracketPolicy: { kind: 'UNLIMITED' },
        scoreEntryMode: 'QR_CODE',
        pin: '2468',
      },
    });
    return createTournamentResponseSchema.parse(response.json());
  }

  it('refuses a client without referee token', async () => {
    const created = await createTournament();

    const response = await testServer!.server.inject({
      method: 'GET',
      url: buildAdminEventsPath(created.tournamentId),
    });

    expect(response.statusCode).toBe(401);
  });

  it('relays public events and events reserved for the referee', async () => {
    const created = await createTournament();
    const baseUrl = await listenOnRandomPort(testServer!.server);
    openedStream = await openEventStream(baseUrl + buildAdminEventsPath(created.tournamentId), {
      authorization: `Bearer ${created.accessToken}`,
    });
    await openedStream.readUntilIncludes('retry: 3000');

    testServer!.dependencies.realtimeEventBus.publish(created.tournamentId, {
      type: 'table-changed',
      audience: 'PUBLIC',
      data: { tableNumber: 1 },
    });
    testServer!.dependencies.realtimeEventBus.publish(created.tournamentId, {
      type: 'score-submitted',
      audience: 'ADMIN',
      data: { matchId: 'm', tableNumber: 1 },
    });

    const receivedText = await openedStream.readUntilIncludes('event: score-submitted');
    expect(receivedText).toContain('event: table-changed');
  });
});
