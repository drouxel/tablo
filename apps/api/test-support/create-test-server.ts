import type { FastifyInstance } from 'fastify';
import { createServer, type ServerDependencies } from '../src/composition-root';
import { InMemoryRealtimeEventBus } from '../src/infrastructure/realtime/in-memory-realtime-event-bus';
import { createMigratedTestDatabase } from './create-migrated-test-database';

export interface TestServer {
  readonly server: FastifyInstance;
  readonly dependencies: ServerDependencies;
}

function createDeterministicRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

export const TEST_JWT_SECRET = 'test-secret-test-secret-test-secret!';

const GENEROUS_RATE_LIMIT = { maximumRequests: 1000, timeWindowMilliseconds: 60_000 };

export async function createTestServer(
  overrides: Partial<ServerDependencies> = {},
): Promise<TestServer> {
  const dependencies: ServerDependencies = {
    database: await createMigratedTestDatabase(),
    realtimeEventBus: new InMemoryRealtimeEventBus(),
    heartbeatIntervalMilliseconds: 60_000,
    webDistDirectory: undefined,
    isLoggingEnabled: false,
    jwtSecret: TEST_JWT_SECRET,
    instanceCreationKey: undefined,
    defaultPublicBaseUrl: undefined,
    creationRateLimit: GENEROUS_RATE_LIMIT,
    loginRateLimit: GENEROUS_RATE_LIMIT,
    random: createDeterministicRandom(7),
    clock: { now: () => new Date() },
    submitScoreRateLimit: GENEROUS_RATE_LIMIT,
    ...overrides,
  };
  const server = await createServer(dependencies);
  return { server, dependencies };
}

export async function listenOnRandomPort(server: FastifyInstance): Promise<string> {
  return server.listen({ port: 0, host: '127.0.0.1' });
}
