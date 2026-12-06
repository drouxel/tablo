import type { IdGeneratorPort } from '@tablo/application';
import { v7 } from 'uuid';

export class UuidV7IdGenerator implements IdGeneratorPort {
  generate(): string {
    return v7();
  }
}
