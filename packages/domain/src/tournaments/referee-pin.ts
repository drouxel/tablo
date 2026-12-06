export const PIN_MIN_LENGTH = 4;
export const PIN_MAX_LENGTH = 64;

export type PinViolation = 'PIN_TOO_SHORT' | 'PIN_TOO_LONG';

/** Retourne la règle violée par un code PIN ou mot de passe administrateur, ou `null` s'il est acceptable. */
export function findPinViolation(pin: string): PinViolation | null {
  if (pin.length < PIN_MIN_LENGTH) {
    return 'PIN_TOO_SHORT';
  }
  return pin.length > PIN_MAX_LENGTH ? 'PIN_TOO_LONG' : null;
}
