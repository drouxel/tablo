const UTF8_ENCODING = 'utf-8';
const FRENCH_EXCEL_ENCODING = 'windows-1252';

export interface ImportSourceText {
  readonly fileName: string | null;
  readonly text: string;
}

/** Décode un fichier en UTF-8 ; si les octets ne sont pas de l'UTF-8 valide, utilise windows-1252. */
export function decodeCsvBytes(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder(UTF8_ENCODING, { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder(FRENCH_EXCEL_ENCODING).decode(bytes);
  }
}

/** Lit un fichier choisi dans le navigateur ; l'analyse du contenu est faite par le domaine. */
export async function readImportFile(file: File): Promise<ImportSourceText> {
  return { fileName: file.name, text: decodeCsvBytes(await file.arrayBuffer()) };
}
