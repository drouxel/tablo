import { describe, expect, it } from 'vitest';
import { tournamentIdSchema } from './tournament-id';

describe('tournamentIdSchema', () => {
  it('accepts a UUID v7', () => {
    expect(tournamentIdSchema.safeParse('0192f3a4-7b1c-7d2e-8f3a-5c6d7e8f9a0b').success).toBe(true);
  });

  it('rejects a UUID of another version', () => {
    expect(tournamentIdSchema.safeParse('f47ac10b-58cc-4372-a567-0e02b2c3d479').success).toBe(
      false,
    );
  });

  it('rejects a value that is not a UUID', () => {
    expect(tournamentIdSchema.safeParse('tournoi-automne').success).toBe(false);
  });
});
