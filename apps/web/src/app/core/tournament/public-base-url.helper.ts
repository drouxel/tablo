import { normalizePublicBaseUrl } from '@tablo/domain';

export const INVALID_PUBLIC_BASE_URL_MESSAGE =
  'Saisissez une adresse http ou https valide, par exemple http://192.168.1.50:3000.';

export type PublicBaseUrlInput =
  | { readonly isValid: true; readonly publicBaseUrl: string }
  | { readonly isValid: false; readonly errorMessage: string };

/** Retourne l'URL de base effective des QR codes : celle du tournoi, à défaut l'origine de la page. */
export function resolveEffectiveBaseUrl(
  publicBaseUrl: string | null,
  currentOrigin: string,
): string {
  return publicBaseUrl ?? currentOrigin;
}

/** Valide et normalise l'URL de base saisie par le juge-arbitre. */
export function validatePublicBaseUrlInput(inputValue: string): PublicBaseUrlInput {
  const publicBaseUrl = normalizePublicBaseUrl(inputValue);
  return publicBaseUrl === null
    ? { isValid: false, errorMessage: INVALID_PUBLIC_BASE_URL_MESSAGE }
    : { isValid: true, publicBaseUrl };
}
