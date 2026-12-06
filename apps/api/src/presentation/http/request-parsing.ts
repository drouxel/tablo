import { tournamentRouteParametersSchema } from '@tablo/contracts';
import type { FastifyRequest } from 'fastify';
import type { ZodMiniType } from 'zod/mini';
import { InvalidRequestError } from './http-errors';

export function parseRouteParameters<Output>(
  schema: ZodMiniType<Output>,
  parameters: unknown,
): Output {
  return parseWith(schema, parameters);
}

export function parseTournamentId(parameters: unknown): string {
  return parseWith(tournamentRouteParametersSchema, parameters).tournamentId;
}

export function parseBody<Output>(schema: ZodMiniType<Output>, body: unknown): Output {
  return parseWith(schema, body);
}

export function extractBearerToken(request: FastifyRequest): string | undefined {
  const header = request.headers.authorization;
  const prefix = 'Bearer ';
  return header?.startsWith(prefix) ? header.slice(prefix.length) : undefined;
}

function parseWith<Output>(schema: ZodMiniType<Output>, input: unknown): Output {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    throw new InvalidRequestError();
  }
  return parsed.data;
}
