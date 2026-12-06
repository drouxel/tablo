import { describe, expect, it } from 'vitest';
import { Argon2PinHasher } from './argon2-pin-hasher';

describe('Argon2PinHasher', () => {
  it('verifies the PIN it hashed and rejects another one', async () => {
    const hasher = new Argon2PinHasher();

    const pinHash = await hasher.hash('2468');

    expect(pinHash.startsWith('$argon2id$')).toBe(true);
    await expect(hasher.verify('2468', pinHash)).resolves.toBe(true);
    await expect(hasher.verify('2469', pinHash)).resolves.toBe(false);
  });

  it('salts each hash', async () => {
    const hasher = new Argon2PinHasher();

    expect(await hasher.hash('2468')).not.toBe(await hasher.hash('2468'));
  });

  it('treats a malformed stored hash as a mismatch', async () => {
    await expect(new Argon2PinHasher().verify('2468', 'not-a-hash')).resolves.toBe(false);
  });
});
