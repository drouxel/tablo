import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestServer, type TestServer } from '../../../test-support/create-test-server';

describe('web application serving', () => {
  let webDistDirectory: string;
  let testServer: TestServer;

  beforeEach(async () => {
    webDistDirectory = await mkdtemp(join(tmpdir(), 'tablo-web-'));
    await mkdir(webDistDirectory, { recursive: true });
    await writeFile(join(webDistDirectory, 'index.html'), '<html><body>tablo</body></html>');
    await writeFile(join(webDistDirectory, 'main-ABC123.js'), 'console.log("tablo");');
    testServer = await createTestServer({ webDistDirectory });
  });

  afterEach(async () => {
    await testServer.server.close();
    await testServer.dependencies.database.destroy();
    await rm(webDistDirectory, { recursive: true, force: true });
  });

  it('falls back to index.html for a client-side route', async () => {
    const response = await testServer.server.inject({
      method: 'GET',
      url: '/t/0192f3a4-7b1c-7d2e-8f3a-5c6d7e8f9a0b/live',
    });

    expect(response.statusCode).toBe(200);
    expect(response.body).toContain('tablo');
    expect(response.headers['content-type']).toContain('text/html');
    expect(response.headers['cache-control']).toBe('no-cache');
  });

  it('serves hashed scripts as immutable', async () => {
    const response = await testServer.server.inject({ method: 'GET', url: '/main-ABC123.js' });

    expect(response.statusCode).toBe(200);
    expect(response.headers['cache-control']).toBe('public, max-age=31536000, immutable');
  });

  it('answers unknown API routes with a JSON 404 instead of the application', async () => {
    const response = await testServer.server.inject({ method: 'GET', url: '/api/unknown' });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({ error: 'NOT_FOUND' });
  });
});
