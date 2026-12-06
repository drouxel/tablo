import {
  CREATE_TOURNAMENT_PATH,
  CREATION_KEY_HEADER,
  INSTANCE_INFO_PATH,
  accessTokenResponseSchema,
  buildAdminLoginPath,
  buildAdminSettingsPath,
  buildAdminTournamentPath,
  buildTournamentPath,
  createTournamentResponseSchema,
  tournamentAdminViewSchema,
  tournamentIdSchema,
  tournamentPublicInfoSchema,
} from '@tablo/contracts';
import { afterEach, describe, expect, it } from 'vitest';
import {
  TEST_JWT_SECRET,
  createTestServer,
  type TestServer,
} from '../../../test-support/create-test-server';
import { JoseRefereeAccessTokenService } from '../../infrastructure/security/jose-referee-access-token-service';

const VALID_REQUEST = {
  name: 'Tournoi Interne Automne',
  date: '2026-11-28',
  tableCount: 12,
  multiBracketPolicy: { kind: 'MAX_N', maximumBracketsPerPlayer: 2 },
  scoreEntryMode: 'HYBRID',
  pin: '2468',
};

describe('tournament routes', () => {
  let testServer: TestServer | undefined;

  afterEach(async () => {
    await testServer?.server.close();
    await testServer?.dependencies.database.destroy();
    testServer = undefined;
  });

  async function startServer(overrides: Parameters<typeof createTestServer>[0] = {}) {
    testServer = await createTestServer(overrides);
    return testServer.server;
  }

  async function createTournament(
    server: Awaited<ReturnType<typeof startServer>>,
    body: object = VALID_REQUEST,
  ) {
    const response = await server.inject({
      method: 'POST',
      url: CREATE_TOURNAMENT_PATH,
      payload: body,
    });
    return { response, created: createTournamentResponseSchema.parse(response.json()) };
  }

  function bearer(token: string) {
    return { authorization: `Bearer ${token}` };
  }

  describe('creation', () => {
    it('creates the tournament with its free tables and opens a referee session', async () => {
      const server = await startServer();

      const { response, created } = await createTournament(server);

      expect(response.statusCode).toBe(201);
      expect(tournamentIdSchema.safeParse(created.tournamentId).success).toBe(true);
      const adminResponse = await server.inject({
        method: 'GET',
        url: buildAdminTournamentPath(created.tournamentId),
        headers: bearer(created.accessToken),
      });
      const adminView = tournamentAdminViewSchema.parse(adminResponse.json());
      expect(adminView).toMatchObject({
        name: 'Tournoi Interne Automne',
        date: '2026-11-28',
        tableCount: 12,
        scoreEntryMode: 'HYBRID',
        multiBracketPolicy: { kind: 'MAX_N', maximumBracketsPerPlayer: 2 },
        publicBaseUrl: null,
        isPublicBaseUrlCustomized: false,
      });
      expect(adminView.tables).toHaveLength(12);
      expect(adminView.tables.every((table) => table.status === 'LIBRE')).toBe(true);
      expect(adminView.tables.map((table) => table.number)).toEqual(
        Array.from({ length: 12 }, (_unused, index) => index + 1),
      );
    });

    it('never stores the PIN in clear text', async () => {
      const server = await startServer();

      await createTournament(server);

      const row = await testServer?.dependencies.database
        .selectFrom('tournaments')
        .select('referee_pin_hash')
        .executeTakeFirstOrThrow();
      expect(row?.referee_pin_hash.startsWith('$argon2id$')).toBe(true);
    });

    it('rejects an invalid configuration with every violated rule', async () => {
      const server = await startServer();

      const response = await server.inject({
        method: 'POST',
        url: CREATE_TOURNAMENT_PATH,
        payload: { ...VALID_REQUEST, name: ' ', tableCount: 65, pin: '12' },
      });

      expect(response.statusCode).toBe(400);
      expect(response.json()).toEqual({
        error: 'INVALID_TOURNAMENT_CONFIGURATION',
        violations: ['NAME_REQUIRED', 'TABLE_COUNT_OUT_OF_RANGE', 'PIN_TOO_SHORT'],
      });
    });

    it('rejects a body that does not match the contract', async () => {
      const server = await startServer();

      const response = await server.inject({
        method: 'POST',
        url: CREATE_TOURNAMENT_PATH,
        payload: { ...VALID_REQUEST, scoreEntryMode: 'SMOKE' },
      });

      expect(response.statusCode).toBe(400);
      expect(response.json()).toEqual({ error: 'INVALID_REQUEST' });
    });

    it('requires the instance creation key when one is configured', async () => {
      const server = await startServer({ instanceCreationKey: 'cle-instance' });

      const info = await server.inject({ method: 'GET', url: INSTANCE_INFO_PATH });
      const withoutKey = await server.inject({
        method: 'POST',
        url: CREATE_TOURNAMENT_PATH,
        payload: VALID_REQUEST,
      });
      const withWrongKey = await server.inject({
        method: 'POST',
        url: CREATE_TOURNAMENT_PATH,
        payload: VALID_REQUEST,
        headers: { [CREATION_KEY_HEADER]: 'mauvaise-cle' },
      });
      const withKey = await server.inject({
        method: 'POST',
        url: CREATE_TOURNAMENT_PATH,
        payload: VALID_REQUEST,
        headers: { [CREATION_KEY_HEADER]: 'cle-instance' },
      });

      expect(info.json()).toEqual({ isCreationKeyRequired: true });
      expect(withoutKey.statusCode).toBe(403);
      expect(withoutKey.json()).toEqual({ error: 'CREATION_KEY_INVALID' });
      expect(withWrongKey.statusCode).toBe(403);
      expect(withKey.statusCode).toBe(201);
    });

    it('lets anyone create a tournament when no key is configured', async () => {
      const server = await startServer();

      const response = await server.inject({ method: 'GET', url: INSTANCE_INFO_PATH });

      expect(response.json()).toEqual({ isCreationKeyRequired: false });
    });

    it('rate limits tournament creation', async () => {
      const server = await startServer({
        creationRateLimit: { maximumRequests: 2, timeWindowMilliseconds: 60_000 },
      });

      await createTournament(server);
      await createTournament(server);
      const response = await server.inject({
        method: 'POST',
        url: CREATE_TOURNAMENT_PATH,
        payload: VALID_REQUEST,
      });

      expect(response.statusCode).toBe(429);
      expect(response.json()).toEqual({ error: 'TOO_MANY_REQUESTS' });
    });
  });

  describe('public information', () => {
    it('exposes the tournament without any secret', async () => {
      const server = await startServer();
      const { created } = await createTournament(server);

      const response = await server.inject({
        method: 'GET',
        url: buildTournamentPath(created.tournamentId),
      });

      expect(tournamentPublicInfoSchema.parse(response.json())).toEqual({
        id: created.tournamentId,
        name: 'Tournoi Interne Automne',
        date: '2026-11-28',
        tableCount: 12,
        scoreEntryMode: 'HYBRID',
      });
      expect(response.body).not.toContain('argon2');
    });

    it('answers 404 for an unknown tournament and 400 for a malformed identifier', async () => {
      const server = await startServer();

      const unknown = await server.inject({
        method: 'GET',
        url: buildTournamentPath('0192f3a4-7b1c-7d2e-8f3a-5c6d7e8f9a0b'),
      });
      const malformed = await server.inject({
        method: 'GET',
        url: buildTournamentPath('tournoi-automne'),
      });

      expect(unknown.statusCode).toBe(404);
      expect(unknown.json()).toEqual({ error: 'TOURNAMENT_NOT_FOUND' });
      expect(malformed.statusCode).toBe(400);
    });
  });

  describe('referee login', () => {
    it('issues a token that opens the admin routes', async () => {
      const server = await startServer();
      const { created } = await createTournament(server);

      const login = await server.inject({
        method: 'POST',
        url: buildAdminLoginPath(created.tournamentId),
        payload: { pin: '2468' },
      });
      const { accessToken } = accessTokenResponseSchema.parse(login.json());
      const admin = await server.inject({
        method: 'GET',
        url: buildAdminTournamentPath(created.tournamentId),
        headers: bearer(accessToken),
      });

      expect(login.statusCode).toBe(200);
      expect(admin.statusCode).toBe(200);
    });

    it('rejects a wrong PIN and an unknown tournament', async () => {
      const server = await startServer();
      const { created } = await createTournament(server);

      const wrongPin = await server.inject({
        method: 'POST',
        url: buildAdminLoginPath(created.tournamentId),
        payload: { pin: '0000' },
      });
      const unknown = await server.inject({
        method: 'POST',
        url: buildAdminLoginPath('0192f3a4-7b1c-7d2e-8f3a-5c6d7e8f9a0b'),
        payload: { pin: '2468' },
      });

      expect(wrongPin.statusCode).toBe(401);
      expect(wrongPin.json()).toEqual({ error: 'INVALID_PIN' });
      expect(unknown.statusCode).toBe(404);
    });

    it('blocks further attempts once the rate limit is reached', async () => {
      const server = await startServer({
        loginRateLimit: { maximumRequests: 3, timeWindowMilliseconds: 60_000 },
      });
      const { created } = await createTournament(server);
      const attempt = () =>
        server.inject({
          method: 'POST',
          url: buildAdminLoginPath(created.tournamentId),
          payload: { pin: '0000' },
        });

      const statusCodes = [
        (await attempt()).statusCode,
        (await attempt()).statusCode,
        (await attempt()).statusCode,
        (await attempt()).statusCode,
      ];

      expect(statusCodes).toEqual([401, 401, 401, 429]);
    });

    it('limits attempts per tournament, not across tournaments', async () => {
      const server = await startServer({
        loginRateLimit: { maximumRequests: 1, timeWindowMilliseconds: 60_000 },
      });
      const first = await createTournament(server);
      const second = await createTournament(server);
      const attempt = (tournamentId: string) =>
        server.inject({
          method: 'POST',
          url: buildAdminLoginPath(tournamentId),
          payload: { pin: '0000' },
        });

      await attempt(first.created.tournamentId);

      expect((await attempt(second.created.tournamentId)).statusCode).toBe(401);
      expect((await attempt(first.created.tournamentId)).statusCode).toBe(429);
    });
  });

  describe('admin access control', () => {
    it('rejects a request without token or with a malformed authorization header', async () => {
      const server = await startServer();
      const { created } = await createTournament(server);
      const url = buildAdminTournamentPath(created.tournamentId);

      const withoutToken = await server.inject({ method: 'GET', url });
      const withBasic = await server.inject({
        method: 'GET',
        url,
        headers: { authorization: 'Basic abc' },
      });

      expect(withoutToken.statusCode).toBe(401);
      expect(withoutToken.json()).toEqual({ error: 'UNAUTHORIZED' });
      expect(withBasic.statusCode).toBe(401);
    });

    it('rejects a token issued for another tournament', async () => {
      const server = await startServer();
      const first = await createTournament(server);
      const second = await createTournament(server);

      const response = await server.inject({
        method: 'GET',
        url: buildAdminTournamentPath(second.created.tournamentId),
        headers: bearer(first.created.accessToken),
      });

      expect(response.statusCode).toBe(401);
    });

    it('rejects an expired token', async () => {
      const server = await startServer();
      const { created } = await createTournament(server);
      const expiredToken = await new JoseRefereeAccessTokenService(
        TEST_JWT_SECRET,
        () => new Date('2020-01-01T00:00:00.000Z'),
      ).issue({ tournamentId: created.tournamentId, refereePinVersion: 1 });

      const response = await server.inject({
        method: 'GET',
        url: buildAdminTournamentPath(created.tournamentId),
        headers: bearer(expiredToken.token),
      });

      expect(response.statusCode).toBe(401);
    });

    it('revokes every token when the PIN version changes', async () => {
      const server = await startServer();
      const { created } = await createTournament(server);
      await testServer?.dependencies.database
        .updateTable('tournaments')
        .set({ referee_pin_version: 2 })
        .execute();

      const response = await server.inject({
        method: 'GET',
        url: buildAdminTournamentPath(created.tournamentId),
        headers: bearer(created.accessToken),
      });

      expect(response.statusCode).toBe(401);
    });
  });

  describe('QR code base url setting', () => {
    it('reports the instance default until the referee customizes it', async () => {
      const server = await startServer({ defaultPublicBaseUrl: 'http://192.168.1.50:3000' });
      const { created } = await createTournament(server);

      const response = await server.inject({
        method: 'GET',
        url: buildAdminTournamentPath(created.tournamentId),
        headers: bearer(created.accessToken),
      });

      expect(response.json()).toMatchObject({
        publicBaseUrl: 'http://192.168.1.50:3000',
        isPublicBaseUrlCustomized: false,
      });
    });

    it('stores a normalized custom url then resets to the default with null', async () => {
      const server = await startServer({ defaultPublicBaseUrl: 'http://192.168.1.50:3000' });
      const { created } = await createTournament(server);
      const patch = (publicBaseUrl: string | null) =>
        server.inject({
          method: 'PATCH',
          url: buildAdminSettingsPath(created.tournamentId),
          headers: bearer(created.accessToken),
          payload: { publicBaseUrl },
        });

      const customized = await patch('https://tournoi.monclub.fr/');
      const reset = await patch(null);

      expect(customized.json()).toMatchObject({
        publicBaseUrl: 'https://tournoi.monclub.fr',
        isPublicBaseUrlCustomized: true,
      });
      expect(reset.json()).toMatchObject({
        publicBaseUrl: 'http://192.168.1.50:3000',
        isPublicBaseUrlCustomized: false,
      });
    });

    it('rejects an invalid url and requires authentication', async () => {
      const server = await startServer();
      const { created } = await createTournament(server);
      const url = buildAdminSettingsPath(created.tournamentId);

      const invalid = await server.inject({
        method: 'PATCH',
        url,
        headers: bearer(created.accessToken),
        payload: { publicBaseUrl: 'monclub.fr' },
      });
      const anonymous = await server.inject({
        method: 'PATCH',
        url,
        payload: { publicBaseUrl: 'https://monclub.fr' },
      });

      expect(invalid.statusCode).toBe(400);
      expect(invalid.json()).toEqual({ error: 'INVALID_PUBLIC_BASE_URL' });
      expect(anonymous.statusCode).toBe(401);
    });
  });
});
