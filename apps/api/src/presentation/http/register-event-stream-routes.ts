import type { RealtimeAudience, RealtimeEventBusPort } from '@tablo/application';
import {
  HEARTBEAT_EVENT_TYPE,
  buildAdminEventsPath,
  buildPublicEventsPath,
  tournamentRouteParametersSchema,
  type HeartbeatEventData,
} from '@tablo/contracts';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { ServerResponse } from 'node:http';
import { formatServerSentEvent } from './server-sent-event-format';
import { parseRouteParameters } from './request-parsing';

export interface EventStreamRouteOptions {
  readonly realtimeEventBus: RealtimeEventBusPort;
  readonly heartbeatIntervalMilliseconds: number;
}

interface EventStreamDefinition extends EventStreamRouteOptions {
  readonly path: string;
  readonly audiences: readonly RealtimeAudience[];
}

const CLIENT_RECONNECTION_DELAY_MILLISECONDS = 3000;

const EVENT_STREAM_HEADERS = {
  'Content-Type': 'text/event-stream; charset=utf-8',
  'Cache-Control': 'no-cache, no-transform',
  Connection: 'keep-alive',
  'X-Accel-Buffering': 'no',
};

/** Flux SSE public : événements destinés à tous les clients du tournoi (tables, matchs). */
export function registerPublicEventsRoute(
  server: FastifyInstance,
  options: EventStreamRouteOptions,
): void {
  registerEventStream(server, {
    ...options,
    path: buildPublicEventsPath(':tournamentId'),
    audiences: ['PUBLIC'],
  });
}

/** Flux SSE du juge-arbitre : événements publics et alertes réservées (à enregistrer dans la zone d'administration). */
export function registerAdminEventsRoute(
  adminScope: FastifyInstance,
  options: EventStreamRouteOptions,
): void {
  registerEventStream(adminScope, {
    ...options,
    path: buildAdminEventsPath(':tournamentId'),
    audiences: ['PUBLIC', 'ADMIN'],
  });
}

function registerEventStream(server: FastifyInstance, definition: EventStreamDefinition): void {
  const openResponses = new Set<ServerResponse>();

  server.addHook('preClose', (done) => {
    openResponses.forEach((response) => response.end());
    openResponses.clear();
    done();
  });

  server.get(definition.path, async (request, reply) => {
    const { tournamentId } = parseRouteParameters(tournamentRouteParametersSchema, request.params);
    reply.hijack();
    openEventStream(request, reply.raw, tournamentId, definition);
    openResponses.add(reply.raw);
    request.raw.on('close', () => openResponses.delete(reply.raw));
    return reply;
  });
}

function openEventStream(
  request: FastifyRequest,
  response: ServerResponse,
  tournamentId: string,
  definition: EventStreamDefinition,
): void {
  response.writeHead(200, EVENT_STREAM_HEADERS);
  response.write(`retry: ${CLIENT_RECONNECTION_DELAY_MILLISECONDS}\n\n`);

  const unsubscribe = definition.realtimeEventBus.subscribe(tournamentId, (event) => {
    if (definition.audiences.includes(event.audience)) {
      response.write(
        formatServerSentEvent({ type: event.type, data: event.data, id: event.sequenceNumber }),
      );
    }
  });
  const heartbeatTimer = setInterval(
    () => response.write(buildHeartbeatEvent()),
    definition.heartbeatIntervalMilliseconds,
  );

  request.raw.on('close', () => {
    clearInterval(heartbeatTimer);
    unsubscribe();
  });
}

function buildHeartbeatEvent(): string {
  const data: HeartbeatEventData = { sentAt: new Date().toISOString() };
  return formatServerSentEvent({ type: HEARTBEAT_EVENT_TYPE, data });
}
