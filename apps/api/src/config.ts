import { normalizePublicBaseUrl } from '@tablo/domain';
import { z } from 'zod';

const MINIMUM_JWT_SECRET_LENGTH = 32;

const environmentSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65_535).default(3000),
  HOST: z.string().min(1).default('0.0.0.0'),
  DATABASE_URL: z.string().min(1),
  WEB_DIST_DIRECTORY: z.string().min(1).optional(),
  PUBLIC_BASE_URL: z
    .string()
    .refine((value) => normalizePublicBaseUrl(value) !== null, 'must be an http(s) URL')
    .optional(),
  JWT_SECRET: z.string().min(MINIMUM_JWT_SECRET_LENGTH).optional(),
  INSTANCE_CREATION_KEY: z.string().min(1).optional(),
});

export interface ApplicationConfiguration {
  readonly port: number;
  readonly host: string;
  readonly databaseUrl: string;
  readonly webDistDirectory: string | undefined;
  readonly publicBaseUrl: string | undefined;
  readonly jwtSecret: string | undefined;
  readonly instanceCreationKey: string | undefined;
}

/** Lit et valide les variables d'environnement ; lève une erreur listant chaque variable invalide. */
export function loadConfiguration(environment: NodeJS.ProcessEnv): ApplicationConfiguration {
  const parsedEnvironment = environmentSchema.safeParse(withoutEmptyValues(environment));
  if (!parsedEnvironment.success) {
    throw new Error(`Invalid environment: ${z.prettifyError(parsedEnvironment.error)}`);
  }
  const variables = parsedEnvironment.data;
  return {
    port: variables.PORT,
    host: variables.HOST,
    databaseUrl: variables.DATABASE_URL,
    webDistDirectory: variables.WEB_DIST_DIRECTORY,
    publicBaseUrl:
      variables.PUBLIC_BASE_URL === undefined
        ? undefined
        : (normalizePublicBaseUrl(variables.PUBLIC_BASE_URL) ?? undefined),
    jwtSecret: variables.JWT_SECRET,
    instanceCreationKey: variables.INSTANCE_CREATION_KEY,
  };
}

function withoutEmptyValues(environment: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  return Object.fromEntries(Object.entries(environment).filter(([, value]) => value !== ''));
}
