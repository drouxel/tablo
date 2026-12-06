import { HEARTBEAT_INTERVAL_MILLISECONDS } from '@tablo/contracts';
import { createServer } from './composition-root';
import { loadConfiguration } from './config';
import { createPostgresDatabase } from './infrastructure/database/create-postgres-database';
import { migrateToLatest } from './infrastructure/database/migrate-to-latest';
import { InMemoryRealtimeEventBus } from './infrastructure/realtime/in-memory-realtime-event-bus';
import { resolveJwtSecret } from './infrastructure/security/resolve-jwt-secret';

const ONE_MINUTE_IN_MILLISECONDS = 60_000;
const SUBMIT_SCORE_RATE_LIMIT = {
  maximumRequests: 60,
  timeWindowMilliseconds: ONE_MINUTE_IN_MILLISECONDS,
};

async function startApplication(): Promise<void> {
  const configuration = loadConfiguration(process.env);
  const database = createPostgresDatabase(configuration.databaseUrl);
  await migrateToLatest(database);

  const server = await createServer({
    database,
    realtimeEventBus: new InMemoryRealtimeEventBus(),
    heartbeatIntervalMilliseconds: HEARTBEAT_INTERVAL_MILLISECONDS,
    webDistDirectory: configuration.webDistDirectory,
    isLoggingEnabled: true,
    jwtSecret: await resolveJwtSecret(database, configuration.jwtSecret),
    instanceCreationKey: configuration.instanceCreationKey,
    defaultPublicBaseUrl: configuration.publicBaseUrl,
    creationRateLimit: { maximumRequests: 20, timeWindowMilliseconds: ONE_MINUTE_IN_MILLISECONDS },
    loginRateLimit: { maximumRequests: 10, timeWindowMilliseconds: ONE_MINUTE_IN_MILLISECONDS },
    random: Math.random,
    clock: { now: () => new Date() },
    submitScoreRateLimit: SUBMIT_SCORE_RATE_LIMIT,
  });

  const stopApplication = async (): Promise<void> => {
    await server.close();
    await database.destroy();
    process.exit(0);
  };
  process.once('SIGINT', () => void stopApplication());
  process.once('SIGTERM', () => void stopApplication());

  await server.listen({ port: configuration.port, host: configuration.host });
}

startApplication().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
