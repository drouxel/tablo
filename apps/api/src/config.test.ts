import { describe, expect, it } from 'vitest';
import { loadConfiguration } from './config';

const DATABASE_URL = 'postgres://tablo@localhost/tablo';

describe('loadConfiguration', () => {
  it('applies defaults for optional variables', () => {
    expect(loadConfiguration({ DATABASE_URL })).toEqual({
      port: 3000,
      host: '0.0.0.0',
      databaseUrl: DATABASE_URL,
      webDistDirectory: undefined,
      publicBaseUrl: undefined,
      jwtSecret: undefined,
      instanceCreationKey: undefined,
    });
  });

  it('reads every variable when provided and normalizes the public base url', () => {
    const jwtSecret = 'a'.repeat(32);

    expect(
      loadConfiguration({
        PORT: '8080',
        HOST: '127.0.0.1',
        DATABASE_URL: 'postgres://tablo@db/tablo',
        WEB_DIST_DIRECTORY: '/app/web',
        PUBLIC_BASE_URL: 'http://192.168.1.50:3000/',
        JWT_SECRET: jwtSecret,
        INSTANCE_CREATION_KEY: 'cle-instance',
      }),
    ).toEqual({
      port: 8080,
      host: '127.0.0.1',
      databaseUrl: 'postgres://tablo@db/tablo',
      webDistDirectory: '/app/web',
      publicBaseUrl: 'http://192.168.1.50:3000',
      jwtSecret,
      instanceCreationKey: 'cle-instance',
    });
  });

  it('treats variables set to an empty string as unset', () => {
    const configuration = loadConfiguration({
      DATABASE_URL,
      JWT_SECRET: '',
      INSTANCE_CREATION_KEY: '',
      PUBLIC_BASE_URL: '',
    });

    expect(configuration.jwtSecret).toBeUndefined();
    expect(configuration.instanceCreationKey).toBeUndefined();
    expect(configuration.publicBaseUrl).toBeUndefined();
  });

  it('rejects a missing database url', () => {
    expect(() => loadConfiguration({})).toThrow(/DATABASE_URL/);
  });

  it('rejects a port outside the valid range', () => {
    expect(() => loadConfiguration({ DATABASE_URL, PORT: '70000' })).toThrow(/PORT/);
  });

  it('rejects a public base url that is not http(s)', () => {
    expect(() => loadConfiguration({ DATABASE_URL, PUBLIC_BASE_URL: 'monclub.fr' })).toThrow(
      /PUBLIC_BASE_URL/,
    );
  });

  it('rejects a JWT secret shorter than 32 characters', () => {
    expect(() => loadConfiguration({ DATABASE_URL, JWT_SECRET: 'court' })).toThrow(/JWT_SECRET/);
  });
});
