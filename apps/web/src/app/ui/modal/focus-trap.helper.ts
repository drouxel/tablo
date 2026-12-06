const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

/** Liste les éléments du conteneur qui peuvent recevoir le focus clavier, dans l'ordre du document. */
export function listFocusableElements(container: HTMLElement): HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)];
}

/**
 * Retourne l'élément qui doit recevoir le focus pour garder la tabulation dans la fenêtre,
 * ou `null` quand le navigateur peut avancer normalement.
 * Un focus hors de la liste (par exemple perdu quand un bouton devient inactif) revient au bord concerné.
 */
export function resolveTrapTarget(
  focusableElements: readonly HTMLElement[],
  activeElement: Element | null,
  isShiftPressed: boolean,
): HTMLElement | null {
  const firstElement = focusableElements[0];
  const lastElement = focusableElements.at(-1);
  if (firstElement === undefined || lastElement === undefined) {
    return null;
  }
  const isFocusLost = !focusableElements.some((element) => element === activeElement);
  if (isFocusLost) {
    return isShiftPressed ? lastElement : firstElement;
  }
  if (isShiftPressed && activeElement === firstElement) {
    return lastElement;
  }
  return !isShiftPressed && activeElement === lastElement ? firstElement : null;
}
