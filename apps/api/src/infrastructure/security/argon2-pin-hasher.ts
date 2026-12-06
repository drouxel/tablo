import type { PinHasherPort } from '@tablo/application';
import { hash, verify } from '@node-rs/argon2';

export class Argon2PinHasher implements PinHasherPort {
  hash(pin: string): Promise<string> {
    return hash(pin);
  }

  async verify(pin: string, pinHash: string): Promise<boolean> {
    try {
      return await verify(pinHash, pin);
    } catch {
      return false;
    }
  }
}
