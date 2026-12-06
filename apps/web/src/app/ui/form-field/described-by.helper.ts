/** Construit la valeur `aria-describedby` d'un champ d'après les textes d'aide et d'erreur affichés. */
export function buildDescribedBy(
  fieldId: string,
  visibleParts: { readonly hasHint: boolean; readonly hasError: boolean },
): string | null {
  const referencedIds = [
    ...(visibleParts.hasHint ? [`${fieldId}-hint`] : []),
    ...(visibleParts.hasError ? [`${fieldId}-error`] : []),
  ];
  return referencedIds.length === 0 ? null : referencedIds.join(' ');
}
