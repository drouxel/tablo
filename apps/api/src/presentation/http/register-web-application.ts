import fastifyStatic from '@fastify/static';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { extname, resolve } from 'node:path';

const IMMUTABLE_ASSET_EXTENSIONS = new Set(['.js', '.css', '.woff2']);

/** Sert l'application Angular compilée et renvoie `index.html` pour toute route applicative. */
export async function registerWebApplication(
  server: FastifyInstance,
  webDistDirectory: string,
): Promise<void> {
  await server.register(fastifyStatic, {
    root: resolve(webDistDirectory),
    cacheControl: false,
    setHeaders: applyCacheControl,
  });

  server.setNotFoundHandler(async (request, reply) => {
    if (isWebApplicationRoute(request)) {
      return reply.sendFile('index.html');
    }
    return reply.code(404).send({ error: 'NOT_FOUND' });
  });
}

function applyCacheControl(reply: FastifyReply, filePath: string): void {
  const isImmutableAsset = IMMUTABLE_ASSET_EXTENSIONS.has(extname(filePath));
  reply.header(
    'Cache-Control',
    isImmutableAsset ? 'public, max-age=31536000, immutable' : 'no-cache',
  );
}

function isWebApplicationRoute(request: FastifyRequest): boolean {
  return request.method === 'GET' && !request.url.startsWith('/api/');
}
