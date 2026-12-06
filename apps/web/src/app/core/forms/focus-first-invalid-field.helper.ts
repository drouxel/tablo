/** Donne le focus au premier champ marqué invalide dans le conteneur ; retourne s'il en existe un. */
export function focusFirstInvalidField(container: HTMLElement): boolean {
  const firstInvalidField = container.querySelector<HTMLElement>('[aria-invalid="true"]');
  firstInvalidField?.focus();
  return firstInvalidField !== null;
}

/** Retourne la valeur saisie dans le champ à l'origine d'un événement. */
export function readInputValue(event: Event): string {
  return (event.target as HTMLInputElement | HTMLSelectElement).value;
}
