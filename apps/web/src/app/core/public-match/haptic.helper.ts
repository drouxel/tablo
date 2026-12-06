const SUBMIT_VIBRATION_MILLISECONDS = 30;

/** Déclenche un bref retour haptique quand l'appareil le permet. */
export function vibrateLightly(): void {
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    navigator.vibrate(SUBMIT_VIBRATION_MILLISECONDS);
  }
}
